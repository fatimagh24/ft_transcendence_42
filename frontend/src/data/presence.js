import { getMe, setMe, subscribeMe } from '../utils/session';

/**
 * The current user's own presence status (SET-07). It lives on the session's
 * user, as the server sent it; nothing is kept in storage. `updateSettings`
 * calls `setMyPresence` once the server has saved the new one.
 *
 * Contract §1.5. Own status has four values; `INVISIBLE` is never sent to
 * other people — they receive `OFFLINE`, which draws the same grey dot.
 */

export const PRESENCE = Object.freeze({
  ONLINE: 'ONLINE',
  IDLE: 'IDLE',
  DND: 'DND',
  INVISIBLE: 'INVISIBLE',
  /** What others see for an invisible or disconnected user. Not a choice. */
  OFFLINE: 'OFFLINE'
});

/** The choices Settings → Privacy offers, in the order the sort tiers use. */
export const PRESENCE_OPTIONS = [
  { value: PRESENCE.ONLINE, label: 'Online' },
  { value: PRESENCE.IDLE, label: 'Idle' },
  { value: PRESENCE.DND, label: 'Do not disturb' },
  { value: PRESENCE.INVISIBLE, label: 'Invisible' }
];

export const PRESENCE_LABELS = {
  [PRESENCE.ONLINE]: 'Online',
  [PRESENCE.IDLE]: 'Idle',
  [PRESENCE.DND]: 'Do not disturb',
  [PRESENCE.INVISIBLE]: 'Invisible',
  [PRESENCE.OFFLINE]: 'Offline'
};

/** Sort tier (WS-30, 1.11): online first, offline last. */
export const PRESENCE_ORDER = {
  [PRESENCE.ONLINE]: 0,
  [PRESENCE.IDLE]: 1,
  [PRESENCE.DND]: 2,
  [PRESENCE.INVISIBLE]: 3,
  [PRESENCE.OFFLINE]: 3
};

const VALID = new Set(PRESENCE_OPTIONS.map((o) => o.value));

export const getMyPresence = () => getMe()?.presence || PRESENCE.ONLINE;

/**
 * @param {'ONLINE'|'IDLE'|'DND'|'INVISIBLE'} next
 */
export function setMyPresence(next) {
  if (VALID.has(next) && getMe()) setMe({ ...getMe(), presence: next });
}

export const subscribeMyPresence = (fn) => subscribeMe(() => fn(getMyPresence()));
