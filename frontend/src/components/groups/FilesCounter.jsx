/** How full the group's Files panel is, for example "12 / 30". Red when it is full. */
export default function FilesCounter({ count, max }) {
  const full = count >= max;
  return (
    <span
      className={`font-mono text-[11px] ${full ? 'text-[var(--danger)]' : 'text-[var(--text-muted)]'}`}
      aria-label={`${count} of ${max} files used`}
      title={full ? 'The panel is full. Remove a file to add another one.' : `${max - count} more can be added`}
    >
      {count} / {max}
    </span>
  );
}
