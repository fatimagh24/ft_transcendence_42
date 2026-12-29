/**
 * The people who asked to join a group (contract §5.4), for its owner and
 * leaders. Asking is `requestJoin` in `data/groups.js`.
 */

import api from '../services/api.js';

/**
 * @typedef {Object} JoinRequest
 * @property {string} id
 * @property {string} groupId
 * @property {{id: string, name: string, initials: string, avatarUrl: string|null, deleted: boolean}} user
 * @property {string} tagline
 * @property {string} requestedAt - ISO 8601 timestamp
 */

/**
 * GET /api/groups/{id}/join-requests, the oldest first.
 * @param {string} groupId
 * @returns {Promise<JoinRequest[]>}
 */
export const getJoinRequests = (groupId) => api.get(`/api/groups/${groupId}/join-requests`);

/** POST .../approve. A full group is a 409 and the request stays in the list. */
export const approveRequest = (groupId, requestId) =>
  api.post(`/api/groups/${groupId}/join-requests/${requestId}/approve`);

/** POST .../reject */
export const rejectRequest = (groupId, requestId) =>
  api.post(`/api/groups/${groupId}/join-requests/${requestId}/reject`);
