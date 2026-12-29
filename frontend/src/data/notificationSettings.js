/**
 * The notification rows of Settings and their defaults. The values live on the
 * server (GET / PATCH /api/me/settings, `services/profile.js`).
 */

/**
 * @typedef {Object} NotificationSettings
 * @property {'all'|'mentions'|'off'} messagesMode - scopes the chat row before the channels apply
 * @property {boolean} messages_inApp
 * @property {boolean} messages_email
 * @property {boolean} taskAssigned_inApp
 * @property {boolean} taskAssigned_email
 * @property {boolean} taskDue_inApp
 * @property {boolean} taskDue_email
 * @property {boolean} taskUpdates_inApp
 * @property {boolean} taskUpdates_email
 * @property {boolean} groupActivity_inApp
 * @property {boolean} groupActivity_email
 * @property {boolean} joinRequests_inApp
 * @property {boolean} joinRequests_email
 * @property {boolean} connections_inApp
 * @property {boolean} connections_email
 * @property {?string} pauseUntil        - ISO 8601, or null when not paused
 * @property {'30m'|'1h'|'4h'|'tomorrow'|'custom'} pauseDuration
 * @property {string} pauseCustom        - "HH:MM", never above 23:59
 * @property {boolean} quietHoursEnabled
 * @property {string} quietHoursStart    - "HH:MM"
 * @property {string} quietHoursEnd      - "HH:MM"
 */

/** @type {NotificationSettings} */
export const DEFAULT_NOTIFICATION_SETTINGS = {
  messagesMode: 'mentions',
  messages_inApp: true,
  messages_email: true,
  taskAssigned_inApp: true,
  taskAssigned_email: true,
  taskDue_inApp: true,
  taskDue_email: true,
  taskUpdates_inApp: true,
  taskUpdates_email: false,
  groupActivity_inApp: true,
  groupActivity_email: false,
  joinRequests_inApp: true,
  joinRequests_email: true,
  connections_inApp: true,
  connections_email: true,
  pauseUntil: null,
  pauseDuration: '30m',
  pauseCustom: '01:00',
  quietHoursEnabled: false,
  quietHoursStart: '22:00',
  quietHoursEnd: '07:00'
};

/**
 * The switch rows on Settings → Notifications, one per event family; each
 * has `<key>_inApp` and `<key>_email` above. Chat messages is not here: its
 * row carries the All / Mentions / Off picker as well. Contract §10.3 maps
 * every notification type onto one of these rows; what has no row (kicked,
 * ownership handed to you, group deleted, GDPR mails) is always sent.
 */
export const NOTIFICATION_ROWS = [
  { key: 'taskAssigned', title: 'Task assigned to me', description: 'When a leader gives you a task, or moves one onto you.' },
  { key: 'taskDue', title: 'Task due soon', description: 'Once, 24 hours before one of your deadlines.' },
  { key: 'taskUpdates', title: 'Task updates', description: 'A task of yours edited or reopened; for leaders, a task finished.' },
  { key: 'groupActivity', title: 'Group activity', description: 'Someone joins, a role changes, details change, a file lands in the panel.' },
  { key: 'joinRequests', title: 'Join requests', description: 'A request to your group; your own request approved, rejected or admitted.' },
  { key: 'connections', title: 'Connections', description: 'A connection request, and when one you sent is accepted.' }
];
