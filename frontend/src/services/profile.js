/**
 * The signed-in account: profile, settings, security, data and support
 * (contract §4, §10).
 */

import api from './api';
import { getPersistedTimeFormat, setTimeFormat } from '../utils/formatTime';
import { getPersistedThemePreference, setThemePreference } from '../utils/theme';
import { setMyPresence } from '../data/presence';
import { getMe, setMe } from '../utils/session';

const LINK_LABELS = { github: 'GitHub', linkedin: 'LinkedIn', portfolio: 'Portfolio' };

/** The server's user as the screens draw it: `academic` and `links` are objects there. */
export function fromApi({ university, major, year, links = [], ...user }) {
  const byLabel = {};
  for (const [key, label] of Object.entries(LINK_LABELS)) {
    byLabel[key] = links.find((l) => l.label === label)?.url || '';
  }
  return { ...user, academic: { university, major, year }, links: byLabel };
}

/** The way back, for the fields Edit profile owns. Only the filled links are sent. */
function toApi({ name, tagline, bio, skills, interests, goals, academic, links }) {
  return {
    name,
    tagline,
    bio,
    skills,
    interests,
    goals,
    ...academic,
    links: links && Object.entries(LINK_LABELS)
      .filter(([key]) => links[key])
      .map(([key, label]) => ({ label, url: links[key] }))
  };
}

// Into the session, so the whole app shows it.
function remember(user) {
  if (getMe()?.id === user.id) setMe(user);
  return fromApi(getMe() || user);
}

/** GET /api/me */
export const getCurrentUser = async () => remember(await api.get('/api/me'));

/** GET /api/users/{id}, with `connection`; `email` only when I may see it. Null when there is no such person. */
export async function getUserById(id) {
  try {
    return fromApi(await api.get(`/api/users/${encodeURIComponent(id)}`));
  } catch (err) {
    if (err.status === 404) return null;
    throw err;
  }
}

/** PATCH /api/me with only what changed. */
export async function updateProfile(changes) {
  const before = toApi(fromApi(getMe()));
  const body = Object.fromEntries(
    Object.entries(toApi(changes)).filter(
      ([key, value]) => value !== undefined && JSON.stringify(value) !== JSON.stringify(before[key])
    )
  );
  return Object.keys(body).length ? remember(await api.patch('/api/me', body)) : fromApi(getMe());
}

/** POST /api/me/avatar; `onProgress` gets the real percent. */
export async function uploadAvatar(blob, onProgress) {
  const form = new FormData();
  form.append('file', blob, 'avatar.jpg');
  return remember(await api.upload('/api/me/avatar', form, { onProgress }));
}

/** DELETE /api/me/avatar */
export const removeAvatar = async () => remember(await api.delete('/api/me/avatar'));

/** POST /api/me/password. Ends every session, this one included. */
export const changePassword = ({ currentPassword, newPassword, confirmPassword }) =>
  api.post('/api/me/password', { currentPassword, newPassword, confirmPassword });

/**
 * POST /api/me/password/set, for an account made with Google. The last real
 * sign-in must be under 10 minutes old, else 403 with the text to show.
 */
export async function setPassword({ newPassword, confirmPassword }) {
  await api.post('/api/me/password/set', { newPassword, confirmPassword });
  setMe({ ...getMe(), hasPassword: true });
}

// Theme and time format belong to this device. Settings previews a draft at
// once, so these are the saved values, not the live ones (SET-02).
const withLocal = (settings) => ({
  ...settings,
  timeFormat: getPersistedTimeFormat(),
  theme: getPersistedThemePreference()
});

/** GET /api/me/settings */
export const getSettings = async () => withLocal(await api.get('/api/me/settings'));

/** PATCH /api/me/settings: pass only the keys that changed, or two fast saves overwrite each other. */
export async function updateSettings({ theme, timeFormat, ...changes }) {
  // The server first: when it refuses, nothing is kept on the device either.
  if (Object.keys(changes).length) await api.patch('/api/me/settings', changes);
  if (changes.presence) setMyPresence(changes.presence);
  if (timeFormat) setTimeFormat(timeFormat);
  if (theme) setThemePreference(theme);
}

// The server names the provider only; Google is the one there is.
const withLogo = (accounts) =>
  accounts.map((a) => ({ ...a, name: 'Google', icon: '/assets/icons/google.svg' }));

/** GET /api/me/accounts */
export const getConnectedAccounts = async () => withLogo(await api.get('/api/me/accounts'));

/** Not a call: Google brings the browser back through /auth/callback to Settings. */
export const linkGoogle = () => {
  window.location.href = '/api/auth/oauth/google/authorize?intent=link';
};

/** DELETE /api/me/accounts/{provider}; 400 when it is the only way to sign in. */
export const unlinkAccount = async (provider) =>
  withLogo(await api.delete(`/api/me/accounts/${provider}`));

/**
 * POST /api/me/2fa/enable gives `{ secret, otpauthUrl, recoveryCodes }`, new ones
 * on every call. 2FA stays off until verifyTwoFactor() sees a right code.
 */
export const enableTwoFactor = () => api.post('/api/me/2fa/enable');

/** POST /api/me/2fa/verify: the authenticator's 6 digits. */
export const verifyTwoFactor = (code) => api.post('/api/me/2fa/verify', { code });

/** POST /api/me/2fa/disable: 6 digits or one recovery code. Ends every session, this one included. */
export const disableTwoFactor = (code) => api.post('/api/me/2fa/disable', { code });

/**
 * POST /api/me/email. Mails a link to the new address; `email` changes when it
 * is opened, until then the user carries `pendingEmail`.
 */
export async function requestEmailChange(email) {
  const { pendingEmail } = await api.post('/api/me/email', { email });
  setMe({ ...getMe(), pendingEmail });
  return pendingEmail;
}

/*
 * Export and deletion ask who it is first (contract §10.2): `proof` is
 * { password }, { totpCode } or { emailCode }. A wrong one throws with its field.
 */

/** POST /api/me/deletion-code: mails the code for { emailCode }. */
export const sendProofCode = () => api.post('/api/me/deletion-code');

/** POST /api/me/export: everything stored about the account, as one object. */
export const exportUserData = (proof) => api.post('/api/me/export', proof);

/** DELETE /api/me. Ends every session, this one included. */
export const deleteAccount = (proof) => api.delete('/api/me', proof);

/**
 * POST /api/support
 * @param {{category: string, message: string, screenshots: {name: string, blob: Blob}[]}} report
 * @returns {Promise<{ticketId: string}>}
 */
export function submitSupportRequest({ category, message, screenshots }) {
  const form = new FormData();
  form.append('category', category);
  form.append('message', message.trim());
  screenshots.forEach(({ name, blob }) => form.append('attachments', blob, name));
  return api.upload('/api/support', form);
}
