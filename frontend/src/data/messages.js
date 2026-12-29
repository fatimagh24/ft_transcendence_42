/**
 * The chat of one group (contract §8): the history over HTTP, everything live
 * over the socket. `useThread` is the only place that holds messages.
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import api from '../services/api.js';
import { onConnectionChange, onGroupMessages, onSendErrors, sendMessage } from '../services/socket.js';
import { uploadToGroup } from './files.js';
import { recheckGroup } from './groups.js';
import { forgetMessagesRow } from './notifications.js';

/**
 * A message as the server sends it (contract §8.1), or a local one that the
 * server does not have yet: those carry `pending` or `failed`.
 * @typedef {Object} Message
 * @property {string} id              - the clientId while the message is local
 * @property {string|null} clientId   - made by the sender; the echo comes back with it
 * @property {{id: string, name: string, initials: string, avatarUrl: (string|null), deleted: boolean}|null} author - null on a system line
 * @property {string} time            - ISO 8601
 * @property {'text'|'file'|'image'|'system'} type
 * @property {string} content
 * @property {string[]} mentions      - user ids, or 'everyone'
 * @property {{id: string}|null} replyTo
 * @property {{id: string, name: string, sizeBytes: number, url: string}|null} file
 * @property {{id: string, url: string, title: string, width: number, height: number}|null} image
 * @property {boolean} [pending]
 * @property {boolean} [failed]
 * @property {string} [error]         - why the server refused it
 * @property {{file: File, blob: Blob, kind: 'file'|'image'}|null} [attachment]
 * @property {number} [progress]      - percent of the attachment uploaded
 * @property {string} [fileId]        - the attachment is on the server, only the message is missing
 */

const PAGE = 50;
// ponytail: one request refreshes at most 100 messages (the server's cap); a
// file further up needs its page loaded again (F5) once its address is dead.
const PAGE_MAX = 100;
// A file address lives 15 minutes (contract §9).
const REFRESH_AFTER = 10 * 60 * 1000;
// No echo by then: "Not sent". Long enough for a reconnect in between.
const ECHO_WAIT = 15000;

/** GET /api/groups/{id}/messages: one page, oldest first, the newest one or the one before a message. */
const fetchMessages = (groupId, { before, limit = PAGE }) => {
  const query = new URLSearchParams({ limit });
  if (before) query.set('before', before);
  return api.get(`/api/groups/${groupId}/messages?${query}`);
};

const isLocal = (m) => Boolean(m.pending || m.failed);
const at = (m) => Date.parse(m.time);
// What the server does not have yet stays at the bottom.
const inOrder = (a, b) => isLocal(a) - isLocal(b) || at(a) - at(b);

/** Adds messages from the server: a known one is replaced, a local copy by its echo. */
function merge(items, incoming) {
  const ids = new Set(incoming.map((m) => m.id));
  const clientIds = new Set(incoming.map((m) => m.clientId).filter(Boolean));
  return [...items.filter((m) => !ids.has(m.id) && !clientIds.has(m.clientId)), ...incoming].sort(inOrder);
}

/**
 * @param {string} groupId
 * @returns {{messages: Message[], loading: boolean, error: Error|null, retry: () => void,
 *   hasOlder: boolean, loadingOlder: boolean, loadOlder: () => Promise<void>,
 *   send: (locals: Message[]) => void, resend: (local: Message) => void, cancel: (local: Message) => void}}
 */
export function useThread(groupId) {
  const [thread, setThread] = useState({ items: [], hasOlder: false, loaded: false, error: null });
  const [loadingOlder, setLoadingOlder] = useState(false);
  const latest = useRef(thread);
  latest.current = thread;
  const loadedAt = useRef(0);

  const setItems = (change) => setThread((prev) => ({ ...prev, items: change(prev.items) }));
  const patch = (clientId, changes) =>
    setItems((items) => items.map((m) => (m.clientId === clientId && isLocal(m) ? { ...m, ...changes } : m)));

  // Sent and waiting for the echo: clientId -> { message, done, timer }.
  const waiting = useRef(new Map());
  const uploads = useRef(new Map()); // clientId -> AbortController
  const cancelled = useRef(new Set()); // clientIds the X was pressed on
  const settle = (clientId, refusal) => {
    const sent = waiting.current.get(clientId);
    if (!sent) return;
    waiting.current.delete(clientId);
    clearTimeout(sent.timer);
    if (refusal !== undefined) patch(clientId, { pending: false, failed: true, error: refusal });
    sent.done();
  };
  const receive = (incoming) => {
    setItems((items) => merge(items, incoming));
    incoming.forEach((m) => settle(m.clientId));
  };
  // 403 or 404: not my group any more. With the fresh group the shell moves me out.
  const lostGroup = (err) => {
    if (err.status === 403 || err.status === 404) recheckGroup(groupId);
  };

  // The newest messages: at first, after every reconnect, and before the file addresses die.
  const load = useCallback(async () => {
    const known = latest.current.items.filter((m) => !isLocal(m)).length;
    try {
      const page = await fetchMessages(groupId, { limit: Math.min(PAGE_MAX, Math.max(PAGE, known)) });
      loadedAt.current = Date.now();
      forgetMessagesRow(groupId); // the server deleted it while serving the page
      const oldest = page.items[0];
      setThread((prev) => {
        // The page must touch what is on the screen. If it does not, more was
        // missed than one page: what is older goes, "Load earlier" brings it back.
        const touches = prev.loaded && (!oldest || prev.items.some((m) => m.id === oldest.id));
        const kept = touches ? prev.items : prev.items.filter((m) => isLocal(m) || (oldest && at(m) > at(oldest)));
        return {
          items: merge(kept, page.items),
          hasOlder: touches ? prev.hasOlder : page.total > page.items.length,
          loaded: true,
          error: null
        };
      });
      page.items.forEach((m) => settle(m.clientId));
    } catch (error) {
      setThread((prev) => ({ ...prev, error: prev.loaded ? null : error }));
      lostGroup(error);
    }
  }, [groupId]);

  const loadOlder = async () => {
    const first = latest.current.items[0];
    if (!first || isLocal(first) || loadingOlder) return;
    setLoadingOlder(true);
    try {
      const page = await fetchMessages(groupId, { before: first.id });
      setThread((prev) => {
        const items = merge(prev.items, page.items);
        const known = items.filter((m) => !isLocal(m)).length;
        return { ...prev, items, hasOlder: page.items.length === PAGE && page.total > known };
      });
    } finally {
      setLoadingOlder(false);
    }
  };

  useEffect(() => {
    const offs = [
      onGroupMessages(groupId, (message) => receive([message])),
      onSendErrors(({ clientId, message, status }) => {
        settle(clientId, message);
        lostGroup({ status });
      }),
      onConnectionChange((connected) => {
        if (!connected) return;
        load();
        // Sent into a connection that was already dead. The same clientId, so never twice.
        waiting.current.forEach((sent) => sendMessage(groupId, sent.message));
      })
    ];
    load();
    const refreshOld = () => {
      if (Date.now() - loadedAt.current > REFRESH_AFTER) load();
    };
    const timer = setInterval(refreshOld, 60000);
    window.addEventListener('focus', refreshOld); // the computer slept, the timer did not run
    return () => {
      offs.forEach((off) => off());
      clearInterval(timer);
      window.removeEventListener('focus', refreshOld);
    };
  }, [groupId, load]);

  /** Uploads the attachment, sends, and resolves once the echo is here or it failed. */
  const deliver = async (local) => {
    const { clientId, attachment } = local;
    let { fileId = null } = local;
    if (attachment && !fileId) {
      const upload = new AbortController();
      uploads.current.set(clientId, upload);
      try {
        const file = await uploadToGroup(groupId, {
          blob: attachment.blob,
          name: attachment.file.name,
          source: 'CHAT',
          onProgress: (progress) => patch(clientId, { progress }),
          signal: upload.signal
        });
        if (upload.signal.aborted) return;
        fileId = file.id;
        patch(clientId, { fileId });
      } catch (err) {
        if (upload.signal.aborted) return;
        patch(clientId, { pending: false, failed: true, error: err.status ? err.message : '' });
        lostGroup(err);
        return;
      } finally {
        uploads.current.delete(clientId);
      }
    }
    const message = {
      clientId,
      type: local.type,
      content: local.content,
      fileId,
      mentions: local.mentions,
      replyToId: local.replyTo?.id || null
    };
    if (!sendMessage(groupId, message)) {
      patch(clientId, { pending: false, failed: true, error: '' });
      return;
    }
    await new Promise((done) => {
      const timer = setTimeout(() => settle(clientId, ''), ECHO_WAIT);
      waiting.current.set(clientId, { message, done, timer });
    });
  };

  // One after the other: a caption must not arrive before its picture.
  const send = async (locals) => {
    setItems((items) => [...items, ...locals]);
    for (const local of locals) {
      if (!cancelled.current.has(local.clientId)) await deliver(local);
    }
  };
  /** "Retry": goes to the end of the thread, as the server will store it. */
  const resend = (local) => {
    const again = { ...local, time: new Date().toISOString(), pending: true, failed: false, error: '', progress: 0 };
    setItems((items) => [...items.filter((m) => m.clientId !== local.clientId), again]);
    deliver(again);
  };

  /** The X on an upload. */
  const cancel = (local) => {
    cancelled.current.add(local.clientId);
    uploads.current.get(local.clientId)?.abort();
    setItems((items) => items.filter((m) => m.clientId !== local.clientId));
  };

  return {
    messages: thread.items,
    loading: !thread.loaded && !thread.error,
    error: thread.error,
    retry: () => {
      setThread((prev) => ({ ...prev, error: null }));
      load();
    },
    hasOlder: thread.hasOlder,
    loadingOlder,
    loadOlder,
    send,
    resend,
    cancel
  };
}
