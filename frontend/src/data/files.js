// Group files (contract §9): the Files panel and the chat attachments.
//
//   fetchFiles    -> GET    /api/groups/{id}/files   (PANEL entries)
//   uploadToGroup -> POST   /api/groups/{id}/files   (multipart, PANEL or CHAT)
//   deleteFile    -> DELETE /api/groups/{id}/files/{fileId}
//
// A file's `url` is signed and dies after 15 minutes: never keep it, load the
// list again (the panel does at every opening and every 10 minutes).

import api from '../services/api.js';
import { LIMITS, FILE_EXTENSIONS, fileExtension, isAllowedImage } from './limits.js';

/**
 * @typedef {Object} GroupFile
 * @property {string} id
 * @property {string} groupId
 * @property {string} name
 * @property {number} sizeBytes
 * @property {string} contentType
 * @property {string} url              - signed /api/files/{id}?exp=&sig=, use as given
 * @property {{id: string, name: string, initials: string, avatarUrl: (string|null), deleted: boolean}} uploadedBy
 * @property {string} uploadedAt       - ISO 8601
 * @property {'PANEL'|'CHAT'} source
 */

/** "1.4 MB" / "812 KB" from a byte count — the contract sends numbers. */
export const formatBytes = (bytes) =>
  bytes >= 1048576 ? `${(bytes / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`;

/**
 * The check the server runs too (contract §9), by extension and size so a
 * renamed or dragged file is caught. Images (the image button) skip the
 * extension list. Returns the Error to throw, or null.
 * @param {File} file
 * @returns {Error|null}
 */
export const fileProblem = (file) => {
  const ext = fileExtension(file.name);
  let message = null;
  if (!FILE_EXTENSIONS.includes(ext) && !isAllowedImage(file)) message = 'That file type is not allowed';
  else if (file.size > LIMITS.FILE_MAX_MB * 1024 * 1024) message = `File must be under ${LIMITS.FILE_MAX_MB} MB`;
  if (!message) return null;
  const err = new Error(message);
  err.field = 'file';
  return err;
};

/**
 * GET /api/groups/{id}/files: the Files panel's list (PANEL is the default).
 * @param {string} groupId
 * @returns {Promise<GroupFile[]>}
 */
export const fetchFiles = (groupId) => api.get(`/api/groups/${groupId}/files`);

/**
 * POST /api/groups/{id}/files. PANEL is leader only and refused at 30 (409);
 * CHAT is any member.
 * @param {string} groupId
 * @param {{blob: Blob, name: string, source: 'PANEL'|'CHAT', onProgress?: (percent: number) => void, signal?: AbortSignal}} options
 * @returns {Promise<GroupFile>}
 */
export const uploadToGroup = (groupId, { blob, name, source, onProgress, signal }) => {
  const form = new FormData();
  form.append('file', blob, name);
  form.append('source', source);
  return api.upload(`/api/groups/${groupId}/files`, form, { onProgress, signal });
};

/**
 * DELETE /api/groups/{id}/files/{fileId}: leader only, PANEL files only.
 * @param {string} groupId
 * @param {string} fileId
 */
export const deleteFile = (groupId, fileId) => api.delete(`/api/groups/${groupId}/files/${fileId}`);
