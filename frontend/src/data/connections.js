// Connections (contract §7), real since F-21: the people graph from the
// signed-in person's point of view. One asks, the other accepts or declines;
// once accepted it is symmetric.
//
//   getConnections          -> GET    /api/me/connections
//   getConnectionRequests   -> GET    /api/me/connections/requests
//   sendConnectionRequest   -> POST   /api/me/connections/requests
//   acceptConnectionRequest -> POST   /api/me/connections/requests/{rid}/accept
//   declineConnectionRequest-> POST   /api/me/connections/requests/{rid}/decline
//   cancelConnectionRequest -> DELETE /api/me/connections/requests/{rid}
//   removeConnection        -> DELETE /api/me/connections/{userId}

import api from '../services/api.js';

/**
 * Connection status between the current user and someone else.
 * NONE        - no connection, no request either way -> show "Connect"
 * PENDING_OUT - current user asked, waiting           -> show "Pending" (disabled)
 * PENDING_IN  - they asked the current user           -> show "Accept" / "Ignore"
 * CONNECTED   - accepted, symmetric                   -> show "Remove connection"
 * @typedef {'NONE'|'PENDING_OUT'|'PENDING_IN'|'CONNECTED'} ConnectionStatus
 */

/**
 * Contract §2.1 Person, embedded in every row that shows a human.
 * @typedef {Object} Person
 * @property {string} id
 * @property {string} name
 * @property {string} initials
 * @property {string|null} avatarUrl
 * @property {boolean} deleted
 */

/**
 * Contract §7 connection, from the current user's point of view. No email on
 * the row (contract v3.1): the search is by name.
 * @typedef {Object} Connection
 * @property {Person} user
 * @property {string} tagline
 * @property {string} connectedAt - ISO 8601 timestamp
 * @property {'ONLINE'|'IDLE'|'DND'|'OFFLINE'} [presence]
 */

/**
 * Contract §7 request. `user` is the OTHER person; `direction` says who asked.
 * @typedef {Object} ConnectionRequest
 * @property {string} id
 * @property {Person} user
 * @property {string} tagline
 * @property {'INCOMING'|'OUTGOING'} direction
 * @property {string} requestedAt - ISO 8601 timestamp
 * @property {'ONLINE'|'IDLE'|'DND'|'OFFLINE'} [presence]
 */

const rid = (id) => encodeURIComponent(id);

/**
 * The signed-in person's connections. Every row carries its presence.
 * @returns {Promise<Connection[]>}
 */
export const getConnections = () => api.get('/api/me/connections');

/**
 * Pending requests, split by direction.
 * @returns {Promise<{incoming: ConnectionRequest[], outgoing: ConnectionRequest[]}>}
 */
export const getConnectionRequests = () => api.get('/api/me/connections/requests');

/**
 * Asks somebody. 409 `field: "status"` when there is already a request either
 * way or a connection: the caller loads the person again to learn which.
 * @param {string} userId
 * @returns {Promise<ConnectionRequest>}
 */
export const sendConnectionRequest = (userId) => api.post('/api/me/connections/requests', { userId });

/**
 * Accepts an incoming request; answers the new connection row.
 * @param {string} requestId
 * @returns {Promise<Connection>}
 */
export const acceptConnectionRequest = (requestId) =>
  api.post(`/api/me/connections/requests/${rid(requestId)}/accept`);

/**
 * Declines an incoming request. The person is not told, and may ask again.
 * @param {string} requestId
 */
export const declineConnectionRequest = (requestId) =>
  api.post(`/api/me/connections/requests/${rid(requestId)}/decline`);

/**
 * Cancels a request I sent.
 * @param {string} requestId
 */
export const cancelConnectionRequest = (requestId) => api.delete(`/api/me/connections/requests/${rid(requestId)}`);

/**
 * Removes a connection, for both people.
 * @param {string} userId
 */
export const removeConnection = (userId) => api.delete(`/api/me/connections/${rid(userId)}`);
