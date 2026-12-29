// Group members (contract §5.4).

import api from '../services/api.js';
import { PRESENCE } from './presence.js';

/**
 * @typedef {Object} GroupMember
 * @property {string} id
 * @property {string} name
 * @property {string} initials
 * @property {'OWNER'|'LEADER'|'MEMBER'} role  - one OWNER per group (N-15)
 * @property {string} joined       - ISO 8601 timestamp
 * @property {'ONLINE'|'IDLE'|'DND'|'OFFLINE'} [presence] - attached by the getters (contract §5.4)
 */

/**
 * GET /api/groups/{id}/members, members only; for anyone else it is the owner alone.
 * @param {string} id
 * @returns {Promise<GroupMember[]>}
 */
export async function getGroupMembers(id, group) {
  if (!group.membership.joined) {
    return [{ ...group.leader, role: 'OWNER', joined: group.createdAt, presence: PRESENCE.OFFLINE }];
  }
  const rows = await api.get(`/api/groups/${id}/members`);
  return rows.map(({ user, ...row }) => ({ ...user, ...row }));
}

/** DELETE /api/groups/{id}/members/{userId} */
export const removeMember = (id, userId) => api.delete(`/api/groups/${id}/members/${userId}`);

/** PATCH /api/groups/{id}/members/{userId}: LEADER or MEMBER; an owner changes only by a transfer. */
export const changeMemberRole = (id, userId, role) =>
  api.patch(`/api/groups/${id}/members/${userId}`, { role });
