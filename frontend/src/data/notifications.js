// Notifications (contract §10.3), real since F-22. ONE list for every bell.
//
//   load                     -> GET    /api/me/notifications (at sign-in and after every reconnect)
//   markNotificationsRead    -> POST   /api/me/notifications/read { ids }
//   markAllNotificationsRead -> POST   /api/me/notifications/read { all: true }
//   deleteNotification       -> DELETE /api/me/notifications/{id}
//   new and bumped rows      <- /user/queue/notifications (a row with a known id replaces it)
//
// The writes change the screen at once and then take the list the server
// answers; a refused one loads the list again. The client never filters what
// the server delivered (§10.3); what arrives about the part of a workspace you
// are looking at is read at once (that is reading, not filtering). New unread
// rows play a short chime.

import { useSyncExternalStore } from 'react';
import api from '../services/api.js';
import { onConnectionChange, onNotifications } from '../services/socket.js';
import { getMe, subscribeMe } from '../utils/session.js';
import { setTitleUnread } from '../utils/documentTitle.js';

/**
 * @typedef {Object} Notification
 * @property {string} id
 * @property {string} type       - contract §10.3 type (MENTION, MESSAGES, TASK_ASSIGNED, …)
 * @property {string} title      - the notification sentence
 * @property {number|null} count - MESSAGES only: unread messages in that group
 * @property {string|null} groupId
 * @property {string|null} groupName
 * @property {{type: 'GROUP'|'WORKSPACE'|'REQUESTS'|'PROFILE', id: string}} target - what opening the row shows
 * @property {string} time       - ISO 8601 timestamp
 * @property {boolean} read
 */

/** @type {Notification[]} */
let list = [];
const listeners = new Set();
// Answers of an older load or write must not overwrite a newer one.
let version = 0;

function set(next) {
  list = next;
  setTitleUnread(list.filter((n) => !n.read).length);
  listeners.forEach((fn) => fn());
}

async function load() {
  const mine = ++version;
  try {
    const rows = await api.get('/api/me/notifications');
    if (mine === version && getMe()) set(rows);
  } catch {
    // The bell keeps what it has; the next connect loads again.
  }
}

// A write: the screen first, then the server's list.
async function write(local, request) {
  const mine = ++version;
  set(local);
  try {
    const rows = await request();
    if (mine === version) set(rows);
  } catch {
    load();
  }
}

// What the workspace shows right now: { groupId, panel } (panel: 'tasks' | 'files' | 'members' | null).
let screen = null;

/** Called by the workspace whenever its panel changes; null when it closes. */
export const setOnScreen = (next) => {
  screen = next;
};

// Which part of the workspace shows what a row is about. Rows of other types
// (join requests, connections, group changes, removals) are never "on screen".
const PART = {
  MESSAGES: 'chat',
  MENTION: 'chat',
  TASK_ASSIGNED: 'tasks',
  TASK_UPDATED: 'tasks',
  TASK_DELETED: 'tasks',
  TASK_DUE: 'tasks',
  FILE_ADDED: 'files',
  FILE_REMOVED: 'files',
  MEMBER_JOINED: 'members',
  MEMBER_LEFT: 'members',
  ROLE_CHANGED: 'members'
};

// Below xl an open panel covers the chat; from xl the chat stays beside it.
const chatVisible = () => !screen.panel || window.matchMedia('(min-width: 1280px)').matches;

function onScreen(row) {
  const part = PART[row.type];
  if (!part || !screen || document.hidden || screen.groupId !== row.groupId) return false;
  return part === 'chat' ? chatVisible() : screen.panel === part;
}

// A short two-note chime made by the browser: no file to download. Chrome lets
// a page play sound only after a click or a key on it, so nothing is tried
// before one (trying would print a warning in the console).
let audio = null;
let allowed = false;
let lastChime = 0;
const allow = () => {
  allowed = true;
};
window.addEventListener('pointerdown', allow, { once: true, capture: true });
window.addEventListener('keydown', allow, { once: true, capture: true });

function chime() {
  const now = Date.now();
  if (!allowed || now - lastChime < 2000) return; // a burst of rows rings once
  lastChime = now;
  try {
    audio ??= new AudioContext();
    if (audio.state === 'suspended') audio.resume().catch(() => {});
    const start = audio.currentTime;
    [880, 1320].forEach((frequency, i) => {
      const at = start + i * 0.12;
      const tone = audio.createOscillator();
      const volume = audio.createGain();
      tone.frequency.value = frequency;
      volume.gain.setValueAtTime(0.0001, at);
      volume.gain.exponentialRampToValueAtTime(0.15, at + 0.02);
      volume.gain.exponentialRampToValueAtTime(0.0001, at + 0.35);
      tone.connect(volume).connect(audio.destination);
      tone.start(at);
      tone.stop(at + 0.4);
    });
  } catch {
    // No sound on this device: the bell still shows the row.
  }
}

// Quick messages bump the same row several times: one DELETE for it, not one per
// bump (two at once made the server answer 500 to the second).
const deleting = new Set();

function receive(row) {
  if (!row?.id) return;
  if (onScreen(row)) {
    // Already in front of you. The chat's "unread messages" row goes, as when
    // the history loads; any other row is read at once: no dot, no sound.
    if (row.type === 'MESSAGES') {
      if (list.some((n) => n.id === row.id)) set(list.filter((n) => n.id !== row.id));
      if (!deleting.has(row.id)) {
        deleting.add(row.id);
        api
          .delete(`/api/me/notifications/${encodeURIComponent(row.id)}`)
          .catch(() => {})
          // a late bump of the same row must not ask again (404)
          .finally(() => setTimeout(() => deleting.delete(row.id), 5000));
      }
      return;
    }
    set([{ ...row, read: true }, ...list.filter((n) => n.id !== row.id)]);
    if (!row.read) api.post('/api/me/notifications/read', { ids: [row.id] }).catch(() => {});
    return;
  }
  set([row, ...list.filter((n) => n.id !== row.id)]);
  if (!row.read) chime();
}

// Signed in: load. Another person: load theirs. Signed out: empty.
// Also run once now: this file may be loaded after the sign-in.
let person = null;
function follow() {
  const id = getMe()?.id || null;
  if (id === person) return;
  person = id;
  version++;
  set([]);
  if (id) load();
}
subscribeMe(follow);
follow();
onNotifications(receive);
// Rows pushed while the socket was down are in the list the server holds.
onConnectionChange((connected) => connected && getMe() && load());

// Development only: after an edit, Vite would run the new copy of this file
// beside the old one, and the old one, still listening to the socket, would
// chime for everything. A full reload leaves one copy.
if (import.meta.hot) import.meta.hot.accept(() => window.location.reload());

/** The list, newest first. */
export const getNotifications = () => list;

/** Re-renders on every change. */
export const subscribeNotifications = (fn) => {
  listeners.add(fn);
  return () => listeners.delete(fn);
};

export const useNotifications = () => useSyncExternalStore(subscribeNotifications, getNotifications, getNotifications);

/** The path a notification's target opens (ADD-07). */
export const notificationHref = (n) => {
  const t = n.target || { type: 'GROUP', id: n.groupId };
  if (t.type === 'WORKSPACE') return `/groups/${t.id}/workspace`;
  if (t.type === 'REQUESTS') return `/groups/${t.id}/settings`;
  if (t.type === 'PROFILE') return `/user/${t.id}`;
  return t.id ? `/groups/${t.id}` : null;
};

/** The × on a row. */
export const deleteNotification = (id) =>
  write(list.filter((n) => n.id !== id), () => api.delete(`/api/me/notifications/${encodeURIComponent(id)}`));

/** @param {string[]} ids */
export const markNotificationsRead = (ids) => {
  if (!list.some((n) => !n.read && ids.includes(n.id))) return;
  write(
    list.map((n) => (ids.includes(n.id) ? { ...n, read: true } : n)),
    () => api.post('/api/me/notifications/read', { ids })
  );
};

export const markAllNotificationsRead = () =>
  write(list.map((n) => ({ ...n, read: true })), () => api.post('/api/me/notifications/read', { all: true }));

/** The workspace's history loaded: the server deleted that group's "unread messages" row. */
export const forgetMessagesRow = (groupId) => {
  if (list.some((n) => n.type === 'MESSAGES' && n.groupId === groupId)) {
    set(list.filter((n) => !(n.type === 'MESSAGES' && n.groupId === groupId)));
  }
};
