/**
 * Display ordering.
 *
 * Every list in the app that a person scans for a name is sorted here, so the
 * rules live in one place instead of being re-derived per panel. These sort at
 * RENDER time and always on a copy — the stored arrays keep their own order,
 * which is insertion order and is what the API will return.
 *
 * Rule shape is the same everywhere: split into groups first, then sort inside
 * each group. Never interleave the two steps.
 */

import { PRESENCE_ORDER } from '../data/presence';

/**
 * Compares two display names. `localeCompare` rather than `<` so that accents
 * and non-Latin names land where a reader expects, and `numeric` so "Lab 2"
 * sorts before "Lab 10".
 *
 * @param {string} [a]
 * @param {string} [b]
 * @returns {number}
 */
export function byName(a, b) {
  return String(a ?? '').localeCompare(String(b ?? ''), undefined, {
    sensitivity: 'base',
    numeric: true
  });
}

/** Sorts a list of plain strings (skills, interests, goals). Returns a copy. */
export function sortNames(values = []) {
  return [...values].sort(byName);
}

/** Sorts any objects carrying a `name` (files, members, groups). Returns a copy. */
export function sortByName(items = [], key = 'name') {
  return [...items].sort((a, b) => byName(a?.[key], b?.[key]));
}

/**
 * Splits a roster into leaders (owner first, then leaders) and members, each
 * alphabetical.
 *
 * Returned as two arrays rather than one flat list because the UI draws a
 * divider between them (WS-29); a flat list would make the panel guess where
 * the boundary is.
 *
 * Role is read from the member's own `role`, which IS that person's membership
 * role on this group. Never infer it from a display string.
 *
 * Inside each group: presence tier first (WS-30 — online, idle, do not
 * disturb, then offline; names in `data/presence.js`), alphabetical inside
 * a tier. A row with no presence sorts as offline.
 *
 * @param {Array<{name?: string, role?: string, presence?: string}>} members
 * @returns {{leaders: Array, members: Array}}
 */
export function sortMembers(members = []) {
  const leaders = [];
  const rest = [];
  for (const m of members) {
    (m?.role === 'LEADER' || m?.role === 'OWNER' ? leaders : rest).push(m);
  }
  const tier = (m) => PRESENCE_ORDER[m?.presence] ?? PRESENCE_ORDER.OFFLINE;
  const byTierThenName = (a, b) => tier(a) - tier(b) || byName(a?.name, b?.name);
  // The owner heads the leaders group regardless of presence.
  leaders.sort((a, b) => Number(b?.role === 'OWNER') - Number(a?.role === 'OWNER') || byTierThenName(a, b));
  rest.sort(byTierThenName);
  return { leaders, members: rest };
}

/**
 * Three groups, in this order (N-36): tasks assigned to me, then "Everyone"
 * tasks (assignee null), then other members' tasks. The first two are
 * ordered by deadline (nearest first, no deadline last); the third by the
 * assignee's name A–Z, then deadline. Title breaks every tie.
 *
 * `me` is the whole user; ownership is matched on `assignee.id` (contract
 * §2.1), never on a display name.
 *
 * @param {Array<{title?: string, dueAt?: string|null, assignee?: {id?: string, name?: string}|null}>} tasks
 * @param {{id?: string}} [me]
 * @returns {Array} a new array; the input is not mutated
 */
export function sortTasks(tasks = [], me = {}) {
  const byDue = (a, b) => {
    if (!a?.dueAt && !b?.dueAt) return 0;
    if (!a?.dueAt) return 1;
    if (!b?.dueAt) return -1;
    return new Date(a.dueAt) - new Date(b.dueAt);
  };
  const byDueThenTitle = (a, b) => byDue(a, b) || byName(a?.title, b?.title);

  const mine = [];
  const everyone = [];
  const others = [];
  for (const t of tasks) {
    if (t?.assignee === null) everyone.push(t);
    else if (Boolean(me?.id) && t?.assignee?.id === me.id) mine.push(t);
    else others.push(t);
  }
  mine.sort(byDueThenTitle);
  everyone.sort(byDueThenTitle);
  others.sort((a, b) => byName(a?.assignee?.name, b?.assignee?.name) || byDueThenTitle(a, b));
  return [...mine, ...everyone, ...others];
}
