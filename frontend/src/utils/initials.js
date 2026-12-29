/**
 * The client's fallback for contract §2.1 `initials` (the server computes the
 * real one): first + last word, or the first two letters of a single word.
 */
export const initialsOf = (name = '') => {
  const parts = String(name).trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
};
