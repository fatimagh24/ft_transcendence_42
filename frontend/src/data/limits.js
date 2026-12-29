/**
 * Field limits.
 *
 * One table for every input in the app: the `maxLength` on the control, the
 * counter under it and the checks before sending all read from here, so a
 * field never accepts more than its check allows.
 *
 * Where `HALAQA-API-CONTRACT.md` states a number it wins: group `name` ≥ 3
 * (§5.2), `maxMembers` 2–50 (§5.2), password ≥ 8 with the complexity rules
 * (§3). The rest are the D-12 decision in the QA fix plan: name 2–50,
 * tagline 80, bio 500, skills/interests 30 chars and 20 items.
 *
 * Counts are characters, not bytes, and an emoji counts as its code units —
 * the same thing `value.length` and the DOM's `maxLength` count, so what the
 * counter says is what the field enforces.
 */
export const LIMITS = {
  // Account
  NAME_MIN: 2,
  NAME_MAX: 50,
  EMAIL_MAX: 254, // RFC 5321 path length
  PASSWORD_MIN: 8,
  // Contract §3.4: at most 72 bytes (the BCrypt limit). The field stops at 72
  // characters; accents and emojis take more than one byte each.
  PASSWORD_MAX: 72,
  // A 2FA recovery code (contract §10.1): 8 characters, no look-alikes.
  RECOVERY_CODE_LENGTH: 8,

  // Profile
  TAGLINE_MAX: 80,
  BIO_MAX: 500,
  UNIVERSITY_MAX: 80,
  MAJOR_MAX: 60,
  LINK_MAX: 200,
  SKILL_MAX: 30,
  SKILLS_MAX: 20,
  INTEREST_MAX: 30,
  INTERESTS_MAX: 20,
  // A goal is a short sentence, not a keyword (PROF-02).
  GOAL_MAX: 60,
  GOALS_MAX: 10,

  // Groups
  GROUP_NAME_MIN: 3,
  GROUP_NAME_MAX: 60,
  COURSE_CODE_MAX: 12,
  DESCRIPTION_MAX: 500,
  TAG_MAX: 24,
  TAGS_MAX: 8,
  MEMBERS_MIN: 2,
  MEMBERS_MAX: 50,

  // Workspace
  TASK_NAME_MAX: 80,
  // Open tasks one person may hold in a group (N-12); DONE tasks do not
  // count, and an "Everyone" task counts against nobody.
  TASKS_PER_PERSON_MAX: 10,
  MESSAGE_MAX: 2000,

  // Uploads
  IMAGE_MAX_MB: 25,
  FILE_MAX_MB: 25,
  // PANEL files per group (contract §9); chat attachments do not count.
  FILES_PER_GROUP_MAX: 30,

  // Support
  SUPPORT_MESSAGE_MAX: 500,
  SUPPORT_FILES_MAX: 5,
  SUPPORT_FILE_MAX_MB: 5,

  // Lists (D-08): items per page on Groups, Explore and Connections. The
  // picker offers every multiple of PAGE_SIZE_MIN up to PAGE_SIZE_MAX, and a
  // list at or under PAGE_SIZE_MIN items shows no pager at all.
  PAGE_SIZE_MIN: 5,
  PAGE_SIZE_DEFAULT: 10,
  PAGE_SIZE_MAX: 30,
  // Search boxes (Explore, Groups, Connections): long enough for any name.
  SEARCH_MAX: 100
};

export default LIMITS;

/** The one email shape every form checks (contract §3.4 spirit: one rule, every screen). */
export const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * Chat and Files panel attachments (N-38, contract §9): documents, archives
 * and code. Images go through the image button (`IMAGE_ACCEPT`); media is
 * left out on purpose. The `accept` attribute is a hint — `uploadFile`
 * enforces the same list by extension.
 */
export const FILE_EXTENSIONS = [
  '.pdf', '.doc', '.docx', '.ppt', '.pptx', '.xls', '.xlsx', '.csv', '.txt', '.md', '.rtf',
  '.zip',
  '.py', '.js', '.ts', '.java', '.c', '.cpp', '.h', '.json', '.ipynb'
];
export const FILE_ACCEPT = FILE_EXTENSIONS.join(',');

/**
 * Images, everywhere a picture is picked (chat image button, covers, avatar).
 * Explicit extensions rather than `image/*`: the picker's default filter shows
 * only these, and `prepareImage` / `uploadFile` refuse anything else — the
 * picker's own "All files" entry is the browser's and cannot be removed.
 */
export const IMAGE_EXTENSIONS = ['.png', '.jpg', '.jpeg', '.webp', '.gif'];
export const IMAGE_ACCEPT = IMAGE_EXTENSIONS.join(',');
const IMAGE_MIME = ['image/png', 'image/jpeg', 'image/webp', 'image/gif'];

/**
 * Allowed picture: by extension, or by MIME type when the name has none — an
 * Android picker can hand over a camera photo named without one.
 * @param {File} file
 */
export const isAllowedImage = (file) =>
  IMAGE_EXTENSIONS.includes(fileExtension(file.name)) || IMAGE_MIME.includes(file.type);

/** `.ext` of a file name, lower-case; '' when there is none. */
export const fileExtension = (name = '') => {
  const i = name.lastIndexOf('.');
  return i > 0 ? name.slice(i).toLowerCase() : '';
};
