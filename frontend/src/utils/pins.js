import api from '../services/api';
import { getMe, setMe, useMe } from './session';

/**
 * Pinned groups (N-25): bookmarks, not membership. Any group card can be
 * starred, joined or not, and Home shows the pinned ones. They live on the
 * account (`pinnedGroupIds`), so every browser shows the same two.
 */

export const PINS_MAX = 2;
const NONE = [];

export const usePins = () => useMe()?.pinnedGroupIds || NONE;

const setPins = (pinnedGroupIds) => {
  const me = getMe();
  if (me) setMe({ ...me, pinnedGroupIds });
};

/** The server already forgot this pin (the group is deleted); only the screen is told. */
export const unpinGroup = (id) => {
  const pins = getMe()?.pinnedGroupIds || NONE;
  if (pins.includes(id)) setPins(pins.filter((p) => p !== id));
};

let saving = false; // two PUTs at once could arrive in the wrong order

/**
 * Pins or unpins with PUT /api/me/pins. The star changes at once and goes back
 * when the server refuses.
 * @throws {Error} with the text to show: the cap, or the server's refusal
 */
export async function togglePin(id) {
  if (saving) return;
  const before = getMe().pinnedGroupIds || NONE;
  const next = before.includes(id) ? before.filter((p) => p !== id) : [...before, id];
  if (next.length > PINS_MAX) throw new Error('Unpin a group first');
  saving = true;
  setPins(next);
  try {
    await api.put('/api/me/pins', { groupIds: next });
  } catch (err) {
    setPins(before);
    throw err;
  } finally {
    saving = false;
  }
}
