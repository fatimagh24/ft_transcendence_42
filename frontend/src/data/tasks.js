/**
 * Tasks (contract §6). Home and the group board share one Task shape. `status`
 * is the only truth about completion: read it with `isTaskDone(task)`.
 */

import api from '../services/api.js';

/** Contract §1.5. There is deliberately no "To do". */
export const TASK_STATUS = Object.freeze({ IN_PROGRESS: 'IN_PROGRESS', DONE: 'DONE' });

/**
 * @typedef {Object} Task
 * @property {string} id
 * @property {string} title
 * @property {string} groupId        - owning group's id
 * @property {string} groupName      - for the Home list
 * @property {{id: string, name: string, initials: string, avatarUrl: (string|null), deleted: boolean}|null} assignee - null = Everyone (N-13)
 * @property {'IN_PROGRESS'|'DONE'} status
 * @property {string|null} dueAt     - ISO 8601 UTC; null = a member looking at somebody else's task
 * @property {{id: string, name: string}} createdBy
 * @property {string} createdAt      - ISO 8601 UTC
 */

/** @param {Task} task */
export const isTaskDone = (task) => task?.status === TASK_STATUS.DONE;

/** GET /api/me/tasks: mine and Everyone's, in all my groups. */
export const fetchMyTasks = () => api.get('/api/me/tasks');

/** GET /api/groups/{id}/tasks: one board. */
export const fetchTasksForGroup = (groupId) => api.get(`/api/groups/${groupId}/tasks`);

/**
 * POST /api/groups/{id}/tasks, owner and leaders.
 * @param {string} groupId
 * @param {{title: string, assigneeId: string|null, dueAt: string}} input - `assigneeId` null = Everyone
 * @returns {Promise<Task>}
 */
export const createTask = (groupId, input) => api.post(`/api/groups/${groupId}/tasks`, input);

/**
 * PATCH /api/groups/{id}/tasks/{taskId}: `{ title?, assigneeId?, dueAt?, status? }`, only what changed.
 * @returns {Promise<Task>}
 */
export const updateTask = (groupId, taskId, patch) => api.patch(`/api/groups/${groupId}/tasks/${taskId}`, patch);

/** DELETE /api/groups/{id}/tasks/{taskId}, owner and leaders. */
export const deleteTask = (groupId, taskId) => api.delete(`/api/groups/${groupId}/tasks/${taskId}`);
