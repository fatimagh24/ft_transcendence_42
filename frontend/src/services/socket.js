/**
 * The one live connection (contract §8.3): STOMP over a WebSocket at /ws on the
 * page's own address (Vite proxies it in development). The parts of the app
 * subscribe through here; nothing else opens a socket.
 *
 *   const off = onGroupMessages(groupId, (message) => ...);
 *   off(); // when the page closes or the group changes
 *
 * - The CONNECT frame carries `Authorization: Bearer <token>`. Before every try
 *   the token is renewed if there is none (api.js renews it 60 s early anyway).
 * - Heart-beats 10 s both ways, ticked by a worker: Chrome slows the timers of
 *   a hidden tab, and late beats would show the person offline (B-09).
 * - Lost connection: tries again after 1, 2, 4, 8, 16, then every 30 s (the
 *   library's exponential back-off, reset by a good connection). Every
 *   subscription is made again; `onConnectionChange` tells the screens, so they
 *   reload what they show (something may have been missed).
 * - ERROR "Your session has expired" (or the token was refused): renew it, reconnect.
 *   ERROR "Your session has ended": end the session (onSessionLost in api.js).
 *
 * - The browser says "offline": drop the socket now (the heart-beats would
 *   take 20 s). "online": a fresh try at once, not after the back-off.
 *
 * App connects after sign-in and disconnects on sign-out.
 */
import { useSyncExternalStore } from 'react';
import { Client, ReconnectionTimeMode, TickerStrategy } from '@stomp/stompjs';
import { endSession, getToken, refresh } from './api';

const subscriptions = new Set(); // { destination, fn, sub }
const statusListeners = new Set();
let client = null;
let connected = false;
// Set by the ERROR "session has expired": the next try renews the token first.
let tokenExpired = false;

function setConnected(value) {
  if (connected === value) return;
  connected = value;
  statusListeners.forEach((fn) => fn(value));
}

function listen(entry) {
  entry.sub = client.subscribe(entry.destination, (frame) => {
    let body = null;
    try {
      body = JSON.parse(frame.body);
    } catch {
      return; // not JSON: nothing the screens can use
    }
    entry.fn(body);
  });
}

/** Opens the connection (after sign-in). Calling it again does nothing. */
export function connectSocket() {
  if (client?.active) return;
  const { protocol, host } = window.location;
  const c = new Client({
    brokerURL: `${protocol === 'https:' ? 'wss' : 'ws'}://${host}/ws`,
    heartbeatIncoming: 10000,
    heartbeatOutgoing: 10000,
    heartbeatStrategy: TickerStrategy.Worker,
    reconnectDelay: 1000,
    reconnectTimeMode: ReconnectionTimeMode.EXPONENTIAL,
    maxReconnectDelay: 30000,
    // A lost connection is dropped at once. A polite close waits for the
    // server's answer, which cannot come without a network: no "Reconnecting...".
    discardWebsocketOnCommFailure: true,
    beforeConnect: async () => {
      if (!getToken() || tokenExpired) await refresh().catch(() => null);
      tokenExpired = false;
      const token = getToken();
      // Signed out meanwhile: stop instead of knocking with no token.
      if (!token) {
        await c.deactivate();
        return;
      }
      c.connectHeaders = { Authorization: `Bearer ${token}` };
    },
    onConnect: () => {
      if (client !== c) return; // an old connection, replaced meanwhile
      subscriptions.forEach(listen);
      setConnected(true);
    },
    onWebSocketClose: () => {
      if (client !== c) return;
      subscriptions.forEach((entry) => (entry.sub = null));
      setConnected(false);
    },
    onStompError: (frame) => {
      if (client !== c) return;
      const message = frame.headers?.message || '';
      if (/ended/i.test(message)) {
        disconnectSocket();
        // The tab that changed the password or deleted the account is told here
        // too, a moment before its own answer. It signs out by itself, with its
        // own message; everybody else is signed out now.
        const ended = getToken();
        setTimeout(() => getToken() === ended && endSession(), 1000);
      } else if (/expired|sign in to continue/i.test(message)) {
        // The server closes the socket after the ERROR; the next try renews first.
        tokenExpired = true;
      }
    }
  });
  client = c;
  c.activate();
}

window.addEventListener('offline', () => client?.forceDisconnect());
window.addEventListener('online', () => {
  if (client && !connected) {
    disconnectSocket();
    connectSocket();
  }
});

/** Closes the connection (sign-out). The subscriptions stay registered. */
export function disconnectSocket() {
  const closing = client;
  client = null;
  subscriptions.forEach((entry) => (entry.sub = null));
  setConnected(false);
  closing?.deactivate();
}

/** `fn(true | false)` on every change; the workspace shows "Reconnecting..." on false. */
export function onConnectionChange(fn) {
  statusListeners.add(fn);
  return () => statusListeners.delete(fn);
}

/** The same, as a hook. */
export const useSocketConnected = () => useSyncExternalStore(onConnectionChange, () => connected);

function subscribe(destination, fn) {
  const entry = { destination, fn, sub: null };
  subscriptions.add(entry);
  if (client?.connected) listen(entry);
  return () => {
    subscriptions.delete(entry);
    entry.sub?.unsubscribe();
  };
}

export const onGroupMessages = (groupId, fn) => subscribe(`/topic/groups/${groupId}/messages`, fn);
export const onGroupTasks = (groupId, fn) => subscribe(`/topic/groups/${groupId}/tasks`, fn);
export const onGroupPresence = (groupId, fn) => subscribe(`/topic/groups/${groupId}/presence`, fn);
export const onNotifications = (fn) => subscribe('/user/queue/notifications', fn);
export const onSendErrors = (fn) => subscribe('/user/queue/errors', fn);

/**
 * `{ clientId, type, content, fileId?, mentions, replyToId }` (§8.3). Returns
 * false when there is no connection, so the bubble becomes "Not sent, Retry";
 * a retry sends the same clientId and the server never stores it twice.
 */
export function sendMessage(groupId, message) {
  if (!client?.connected) return false;
  client.publish({ destination: `/app/groups/${groupId}/messages`, body: JSON.stringify(message) });
  return true;
}
