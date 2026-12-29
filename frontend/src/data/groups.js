/**
 * Groups (contract §5). One store for the whole app: every group the server
 * sends goes in, every screen reads from it, so they always agree.
 */

import { useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import api from '../services/api.js';
import { unpinGroup } from '../utils/pins.js';

/**
 * A group, as both GET /me/groups and GET /groups return it (contract §5.1).
 * @typedef {Object} Group
 * @property {string} id
 * @property {string} name
 * @property {string} course          - course code, '' when blank
 * @property {string} category
 * @property {string} type            - one of GROUP_TYPES
 * @property {string} membershipType  - one of MEMBERSHIP_TYPES
 * @property {number} members         - member count (the roster is the truth)
 * @property {number} maxMembers
 * @property {{role: 'OWNER'|'LEADER'|'MEMBER'|null, joined: boolean}} membership
 * @property {{id: string, name: string, initials: string, avatarUrl: string|null, deleted: boolean}} leader
 * @property {string} description
 * @property {string[]} tags
 * @property {number} pendingRequests - people waiting for an answer; 0 unless you lead the group
 * @property {boolean} pendingRequest - you asked to join and nobody answered yet
 * @property {string} cover           - path under /assets
 * @property {string} initials        - 2-letter fallback badge
 * @property {'violet'|'sky'|'amber'|'rose'} accent - name, mapped through CATEGORY_ACCENTS
 * @property {string} createdAt      - ISO 8601
 * @property {string} lastActiveAt   - ISO 8601, the newest message / task / file
 */

/** Accent name -> the CSS variables that tint a card, badge and header. */
export const CATEGORY_ACCENTS = {
  violet: { name: 'violet', solid: 'var(--category-3-solid)', tint: 'var(--category-3-tint)' },
  sky: { name: 'sky', solid: 'var(--category-2-solid)', tint: 'var(--category-2-tint)' },
  amber: { name: 'amber', solid: 'var(--category-1-solid)', tint: 'var(--category-1-tint)' },
  rose: { name: 'rose', solid: 'var(--category-4-solid)', tint: 'var(--category-4-tint)' }
};

/** Resolves a group's accent name to its colors; an unknown name falls back to sky. */
export const accentOf = (group) => CATEGORY_ACCENTS[group?.accent] || CATEGORY_ACCENTS.sky;

// The stock covers, in picker order; the first is the default for a new group
// and the fallback when a cover fails to load.
export const COVER_OPTIONS = [
  { id: 'algo', path: '/assets/group-algorithms.webp', label: 'Algorithms & CS' },
  { id: 'capstone', path: '/assets/group-capstone.webp', label: 'Capstone & Projects' },
  { id: 'db', path: '/assets/group-database.webp', label: 'Database & Systems' },
  { id: 'math', path: '/assets/group-calculus.webp', label: 'Math & Quantitative' },
  { id: 'intro', path: '/assets/group-intro-prog.webp', label: 'Programming & Web' },
  { id: 'design', path: '/assets/group-design.webp', label: 'Design & UI/UX' }
];
export const DEFAULT_COVER = COVER_OPTIONS[0].path;

// Pickers are alphabetical (N-03); "All" stays first and "Other" last.
export const EXPLORE_CATEGORIES = [
  'All',
  'Business',
  'Computer Science',
  'Data Science',
  'Design',
  'Information Systems',
  'Mathematics',
  'Software Engineering',
  'Other'
];

export const GROUP_TYPES = ['All Types', 'Community', 'Exam Prep', 'Project Team', 'Study Group'];

export const MEMBERSHIP_TYPES = ['All Access', 'Open to Join', 'Request to Join'];

// ---------------------------------------------------------------- the store

/** @type {Map<string, Group>} replaced on every change, never written in place */
let groups = new Map();
const listeners = new Set();

const publish = (next) => {
  groups = next;
  listeners.forEach((fn) => fn());
};

const keep = (group) => {
  publish(new Map(groups).set(group.id, group));
  return group;
};

const subscribe = (fn) => {
  listeners.add(fn);
  return () => listeners.delete(fn);
};

/** Forgets a group you left or deleted; a page that still needs it asks the server again. */
export const dropGroup = (id) => {
  const next = new Map(groups);
  if (next.delete(id)) publish(next);
};

/** Nothing of one person stays for the next one. */
export const clearGroups = () => publish(new Map());

/** The whole store, live. */
export const useGroups = () => useSyncExternalStore(subscribe, () => groups);

/** The groups you are in; complete once `fetchMyGroups` has answered. */
export function useMyGroups() {
  const all = useGroups();
  return useMemo(() => [...all.values()].filter((g) => g.membership.joined), [all]);
}

/**
 * One group by id, asked from the server when the store does not have it (a
 * refresh, a shared link). `error.status` 404 means there is no such group.
 */
export function useGroup(id) {
  const group = useGroups().get(id) || null;
  const [failed, setFailed] = useState(null);
  const error = failed && failed.id === id ? failed.error : null;
  useEffect(() => {
    if (id && !group && !error) fetchGroup(id).catch((err) => setFailed({ id, error: err }));
  }, [id, group, error]);
  return { group, error, retry: () => setFailed(null) };
}

// ---------------------------------------------------------------- the server

/** GET /api/me/groups */
export async function fetchMyGroups() {
  const mine = await api.get('/api/me/groups');
  const next = new Map([...groups].filter(([, g]) => !g.membership.joined));
  mine.forEach((g) => next.set(g.id, g));
  publish(next);
  return mine;
}

/**
 * GET /api/groups, one page of Explore. `page` is zero-based; "All ..." choices are not sent.
 * @returns {Promise<{items: Group[], page: number, size: number, total: number}>}
 */
export async function searchGroups({ search, category, type, access, sort, dir, page, size }) {
  const query = new URLSearchParams({ sort, dir, page, size });
  if (search.trim()) query.set('search', search.trim());
  if (category !== 'All') query.set('category', category);
  if (type !== 'All Types') query.set('type', type);
  if (access !== 'All Access') query.set('access', access);
  const result = await api.get(`/api/groups?${query}`);
  const next = new Map(groups);
  result.items.forEach((g) => next.set(g.id, g));
  publish(next);
  return result;
}

/** GET /api/groups/{id}: any group, a member or not. */
export const fetchGroup = async (id) => keep(await api.get(`/api/groups/${encodeURIComponent(id)}`));

/** Asks again for a group that may be gone: it was deleted, or you are not in it any more. */
export const recheckGroup = (id) =>
  fetchGroup(id).catch((err) => {
    if (err.status === 404) dropGroup(id);
  });

/** The pinned groups for Home. One that was deleted loses its pin instead of failing the rest. */
export const fetchPinnedGroups = (ids) =>
  Promise.all(
    ids.map((id) =>
      fetchGroup(id).catch((err) => {
        if (err.status !== 404) throw err;
        unpinGroup(id);
      })
    )
  );

/** POST /api/groups; the creator becomes the owner. */
export const createGroup = async (input) => keep(await api.post('/api/groups', input));

/** PATCH /api/groups/{id}. The answer also says who was let in when the group opened. */
export async function updateGroup(id, patch) {
  const { admitted, stillPending, ...group } = await api.patch(`/api/groups/${id}`, patch);
  keep(group);
  return { admitted, stillPending };
}

/** DELETE /api/groups/{id}, owner only. The page drops the group when it leaves. */
export async function deleteGroup(id) {
  await api.delete(`/api/groups/${id}`);
  unpinGroup(id);
}

// A 409 means the page was out of date (full, opened, already let in): show the group as it is now.
const refreshOnConflict = (id) => (err) => {
  if (err.status === 409) fetchGroup(id).catch(() => {});
  throw err;
};

/** POST /api/groups/{id}/join, "Open to Join" groups only. */
export const joinGroup = async (id) =>
  keep(await api.post(`/api/groups/${id}/join`).catch(refreshOnConflict(id)));

/** POST /api/groups/{id}/join-requests, "Request to Join" groups: the owner or a leader answers. */
/**
 * Join from a card: an open group joins at once, any other gets a request. One at a time:
 * a double click sent two (F-24). `toast(text, variant)` tells the result. Returns `join(group)`.
 */
export function useJoin(toast) {
  const [joiningId, setJoiningId] = useState(null);
  return async (group) => {
    if (joiningId) return;
    setJoiningId(group.id);
    try {
      if (group.membershipType === 'Open to Join') {
        await joinGroup(group.id);
        toast(`Joined "${group.name}"`);
      } else {
        await requestJoin(group.id);
        toast(`Request sent to join "${group.name}"`, 'neutral');
      }
    } catch (err) {
      toast(err.message || 'Could not join the group', 'danger');
    } finally {
      setJoiningId(null);
    }
  };
}

export async function requestJoin(id) {
  await api.post(`/api/groups/${id}/join-requests`).catch(refreshOnConflict(id));
  const group = groups.get(id);
  if (group) keep({ ...group, pendingRequest: true });
}

/** POST /api/groups/{id}/leave. An owner transfers the group first; the last person out deletes it. */
export const leaveGroup = (id) => api.post(`/api/groups/${id}/leave`);

/** POST /api/groups/{id}/transfer-ownership: you stay as a leader. */
export async function transferOwnership(id, userId) {
  await api.post(`/api/groups/${id}/transfer-ownership`, { userId });
  return fetchGroup(id);
}
