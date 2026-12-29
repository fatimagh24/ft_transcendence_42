/**
 * Group-level permissions (N-15). Sibling of `can()` in taskPermissions.js;
 * different arguments, so a separate table.
 *
 * Roles: OWNER (one per group, the creator until ownership is transferred),
 * LEADER, MEMBER. Every check reads `group.membership.role` or a roster row's
 * `role` — never a name or display string.
 */

const OWNER_ONLY = new Set([
  'deleteGroup',
  'transferOwnership',
  'changeMembershipType',
  'promoteToLeader',
  'demoteLeader',
  'removeLeader'
]);

const LEADER_AND_UP = new Set(['editDetails', 'manageJoinRequests', 'removeMember']);

/** Owner or leader — the old "isLeader" read, now covering both. */
export const isLeaderOrOwner = (role) => role === 'LEADER' || role === 'OWNER';

/**
 * @param {'OWNER'|'LEADER'|'MEMBER'|null|undefined} role  the viewer's membership role
 * @param {string} action  one of the sets above
 * @returns {boolean}
 */
export function canGroup(role, action) {
  if (role === 'OWNER') return OWNER_ONLY.has(action) || LEADER_AND_UP.has(action);
  if (role === 'LEADER') return LEADER_AND_UP.has(action);
  return false;
}

/** Badge text for a roster row or card; null for a plain member. */
export const roleLabel = (role) => (role === 'OWNER' ? 'Owner' : role === 'LEADER' ? 'Leader' : null);
