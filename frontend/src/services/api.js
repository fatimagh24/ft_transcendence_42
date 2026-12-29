/**
 * The one HTTP client (contract §1, §3). Every server call goes through here;
 * nothing else in the app touches `fetch`.
 *
 *   const group = await api.get(`/api/groups/${id}`);
 *   const task = await api.post(`/api/groups/${id}/tasks`, { title });
 *
 * - Base URL from VITE_API_URL (.env.example); same origin when empty (Vite
 *   proxies /api and /ws in development).
 * - The access token lives in this module only, never in storage (§3.1). Every
 *   call sends it as `Authorization: Bearer`; `credentials: 'include'` carries
 *   the httpOnly refresh cookie.
 * - A non-2xx answer throws an Error with `.status`, `.field` (null when
 *   none) and `.code` when the body has one (§1.6); forms read `err.field`.
 * - 204 resolves to null. No connection at all is status 0 with OFFLINE.
 * - A 401 outside /api/auth/ refreshes once and repeats the call once; a second
 *   401 ends the session and tells every `onSessionLost` listener.
 */

import { setMe } from '../utils/session';

const BASE = (import.meta.env.VITE_API_URL || '').replace(/\/$/, '');

const OFFLINE = 'Could not reach the server. Check your connection and try again.';

let token = null;
let renewTimer = null;
const lostListeners = new Set();

function httpError(status, data, fallback) {
  // No JSON of ours on a 5xx: a proxy answered (Vite, Caddy), the backend is not there.
  const err = new Error(data?.message || (status >= 500 && !data ? OFFLINE : fallback));
  err.status = status;
  err.field = data?.field ?? null;
  if (data?.code) err.code = data.code;
  return err;
}

/** Keeps the token and the user of an auth response (§3.3), renews before it ends. */
export function setSession({ token: next, expiresIn, user }) {
  token = next;
  setMe(user);
  clearTimeout(renewTimer);
  if (!(expiresIn > 0)) return;
  // 60 s early, so the chat socket never holds a dead token; a short test
  // lifetime (JWT_ACCESS_TTL_SECONDS=30) renews at half time instead.
  const seconds = Math.max(expiresIn - 60, expiresIn / 2);
  renewTimer = setTimeout(() => refresh().catch(() => {}), seconds * 1000);
}

export function clearSession() {
  token = null;
  setMe(null);
  clearTimeout(renewTimer);
}

export const getToken = () => token;

/** `fn` runs when a signed-in session ends without a sign-out. Returns the unsubscribe. */
export function onSessionLost(fn) {
  lostListeners.add(fn);
  return () => lostListeners.delete(fn);
}

/**
 * Ends a signed-in session without a sign-out and tells every onSessionLost listener.
 * The server ended it, so the browser still holds a dead refresh cookie: the server is
 * asked to clear it, or every later page load would send it again and log a 401.
 */
export function endSession(cookieDead = true) {
  const hadSession = token !== null;
  clearSession();
  if (cookieDead) sendJson('POST', '/api/auth/logout').catch(() => {});
  if (hadSession) lostListeners.forEach((fn) => fn());
}

/** One fetch, no retry: { status, data }. Throws only when the server cannot be reached. */
async function sendJson(method, path, body, signal) {
  const headers = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  let res;
  try {
    res = await fetch(`${BASE}${path}`, {
      method,
      credentials: 'include',
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
      signal
    });
  } catch (err) {
    if (err.name === 'AbortError') throw err;
    throw httpError(0, { message: OFFLINE });
  }
  const isJson = (res.headers.get('content-type') || '').includes('application/json');
  const data = isJson ? await res.json().catch(() => null) : null;
  return { status: res.status, data };
}

/** One XMLHttpRequest upload: real progress in percent, real cancel. Same result as sendJson. */
function sendForm(path, formData, onProgress, signal) {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(new DOMException('The upload was cancelled.', 'AbortError'));
      return;
    }
    const xhr = new XMLHttpRequest();
    xhr.open('POST', `${BASE}${path}`);
    xhr.withCredentials = true;
    if (token) xhr.setRequestHeader('Authorization', `Bearer ${token}`);
    if (onProgress) {
      xhr.upload.onprogress = (e) => {
        if (e.lengthComputable) onProgress(Math.round((e.loaded / e.total) * 100));
      };
    }
    xhr.onload = () => {
      let data = null;
      try {
        data = xhr.responseText ? JSON.parse(xhr.responseText) : null;
      } catch {
        // not JSON: the fallback message is used
      }
      resolve({ status: xhr.status, data });
    };
    xhr.onerror = () => reject(httpError(0, { message: OFFLINE }));
    xhr.onabort = () => reject(new DOMException('The upload was cancelled.', 'AbortError'));
    signal?.addEventListener('abort', () => xhr.abort(), { once: true });
    xhr.send(formData);
  });
}

/** Runs `send`, refreshes once on a 401 outside /api/auth/, and turns a non-2xx into an Error. */
async function call(send, path, label) {
  let { status, data } = await send();
  if (status === 401 && !path.startsWith('/api/auth/')) {
    if (await refresh()) ({ status, data } = await send());
    if (status === 401) endSession();
  }
  if (status >= 200 && status < 300) return data;
  throw httpError(status, data, `${label} failed (${status})`);
}

let refreshing = null;

/**
 * POST /api/auth/refresh. The backend swaps the cookie each time and ends every
 * session when an old one is used again, so there is one refresh at a time: one
 * shared promise in this tab, and a Web Lock across tabs (a browser without
 * locks only gets the first). Resolves the auth response, or null when nobody
 * is signed in (204) or the cookie is dead (401).
 */
export function refresh() {
  if (refreshing) return refreshing;
  const run = () => sendJson('POST', '/api/auth/refresh');
  const once = typeof navigator !== 'undefined' && navigator.locks
    ? navigator.locks.request('halaqa-refresh', run)
    : run();
  refreshing = once
    .then(({ status, data }) => {
      if (status === 200 && data?.token) {
        setSession(data);
        return data;
      }
      if (status === 204 || status === 401) {
        endSession(status === 401);
        return null;
      }
      throw httpError(status, data, `Refresh failed (${status})`);
    })
    .finally(() => {
      refreshing = null;
    });
  return refreshing;
}

const json = (method) => (path, body, { signal } = {}) =>
  call(() => sendJson(method, path, body, signal), path, `${method} ${path}`);

const api = {
  get: (path, { signal } = {}) => call(() => sendJson('GET', path, undefined, signal), path, `GET ${path}`),
  post: (path, body, options) => json('POST')(path, body ?? {}, options),
  put: (path, body, options) => json('PUT')(path, body ?? {}, options),
  patch: (path, body, options) => json('PATCH')(path, body ?? {}, options),
  /** a body is allowed: deleting the account sends its proof (§4) */
  delete: (path, body, options) => json('DELETE')(path, body, options),

  /** multipart, for the two upload endpoints (§4.2 avatar, §9 files) */
  upload: (path, formData, { onProgress, signal } = {}) =>
    call(() => sendForm(path, formData, onProgress, signal), path, 'Upload')
};

export default api;
