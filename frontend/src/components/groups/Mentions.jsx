import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { Users } from 'lucide-react';
import Avatar from '../common/Avatar';
import useMediaQuery, { NARROW } from '../../utils/useMediaQuery';
import useBodyScrollLock from '../../utils/useBodyScrollLock';
import { sortByName } from '../../utils/sort';

/**
 * Chat mentions (N-19). The composer writes "@Name" into the text and sends
 * `mentions: [userId]` (contract §8.1, ids never names); the bubble draws each
 * mentioned name as a chip that opens the person's profile. "@everyone" is the
 * reserved id `EVERYONE`: pinned first in the picker, counts as a mention of
 * every member (highlight + bell), opens nothing.
 */
export const EVERYONE = 'everyone';
const EVERYONE_ROW = { id: EVERYONE, name: 'everyone' };

/** True when the message calls this person out, by id or through @everyone. */
export const mentionsUser = (mentions = [], userId) => mentions.includes(userId) || mentions.includes(EVERYONE);

/** The "@query" the caret is inside, or null. */
export function mentionAtCaret(text, caret) {
  const before = text.slice(0, caret);
  const m = /(^|\s)@([^\s@]*(?: [^\s@]*)?)$/.exec(before);
  if (!m) return null;
  return { start: before.length - m[2].length - 1, query: m[2] };
}

/**
 * "@everyone" first when it matches, then members by name, alphabetical,
 * capped. `canEveryone` — owner and leaders only (contract §8.1): a member
 * never sees the row, and a typed "@everyone" stays plain text for them.
 */
export function matchMembers(members, query, limit = 6, canEveryone = false) {
  const q = query.trim().toLowerCase();
  const rows = sortByName(members.filter((m) => !q || m.name.toLowerCase().includes(q)));
  if (canEveryone && (!q || 'everyone'.startsWith(q))) rows.unshift(EVERYONE_ROW);
  return rows.slice(0, limit);
}

/** Ids of `people` whose "@Name" is still in the text at send time, plus EVERYONE when allowed. */
export function mentionIdsIn(text, people, canEveryone = false) {
  const ids = people.filter((p) => text.includes(`@${p.name}`)).map((p) => p.id);
  if (canEveryone && /(^|\s)@everyone(?![\w])/.test(text)) ids.push(EVERYONE);
  return ids;
}

/**
 * Props:
 * - members  - matched rows ({ id, name, initials, presence? })
 * - active   - highlighted index (arrow keys live in the textarea)
 * - onPick(member), onClose
 * Desktop: floats above the composer (parent is `relative`). Phone: a bottom
 * sheet portalled to <body>, like the FilterBar and Select menus.
 */
export function MentionPicker({ members, active, onPick, onClose }) {
  const isNarrow = useMediaQuery(NARROW);
  const listRef = useRef(null);
  useBodyScrollLock(isNarrow);

  useEffect(() => {
    listRef.current?.children[active]?.scrollIntoView?.({ block: 'nearest' });
  }, [active]);

  const rows = (
    <ul ref={listRef} role="listbox" aria-label="Mention a member" className="max-h-64 overflow-y-auto py-1">
      {members.length === 0 && <li className="px-3 py-2 text-xs text-[var(--text-muted)]">No member matches</li>}
      {members.map((m, i) => (
        <li
          key={m.id}
          role="option"
          aria-selected={i === active}
          onMouseDown={(e) => {
            e.preventDefault(); // keep the textarea focused
            onPick(m);
          }}
          className={`px-3 py-2 flex items-center gap-2.5 cursor-pointer text-[13px] font-bricolage ${
            i === active ? 'bg-[var(--bg-hover)] text-[var(--text-primary)]' : 'text-[var(--text-secondary)]'
          }`}
        >
          {m.id === EVERYONE ? (
            <span className="w-6 h-6 rounded-full bg-[var(--accent-tint)] text-[var(--accent)] flex items-center justify-center shrink-0">
              <Users size={13} />
            </span>
          ) : (
            <Avatar user={m} size="xs" showPresence />
          )}
          <span className="truncate">{m.id === EVERYONE ? '@everyone' : m.name}</span>
          {m.id === EVERYONE && <span className="ml-auto text-[10px] text-[var(--text-muted)]">Notify all members</span>}
        </li>
      ))}
    </ul>
  );

  if (isNarrow) {
    return createPortal(
      <div className="fixed inset-0 z-50 flex items-end bg-[var(--modal-backdrop)]" onMouseDown={onClose}>
        <div
          className="w-full bg-[var(--bg-card)] border-t border-[var(--border)] rounded-t-2xl shadow-2xl animate-in slide-in-from-bottom duration-200"
          onMouseDown={(e) => e.stopPropagation()}
        >
          <p className="px-4 pt-3 pb-1 text-[11px] font-bold uppercase tracking-wider text-[var(--text-muted)]">Mention</p>
          {rows}
        </div>
      </div>,
      document.body
    );
  }

  return (
    <div className="absolute left-0 bottom-full mb-2 w-64 max-w-full bg-[var(--bg-card)] border border-[var(--border)] rounded-xl shadow-[var(--shadow-popover)] z-30 overflow-hidden animate-in fade-in zoom-in-95 duration-150">
      {rows}
    </div>
  );
}

/**
 * Message text with each mentioned name as a chip.
 * Props:
 * - content, mentions (ids), people (id -> { id, name, ... })
 * - isUser (bubble is mine: chips use the inverted palette)
 * - onOpen(user, anchorEl)
 */
export function MentionText({ content, mentions = [], people = {}, isUser = false, onOpen }) {
  const named = mentions.map((id) => (id === EVERYONE ? EVERYONE_ROW : people[id])).filter((p) => p?.name);
  if (named.length === 0 || !content) return <p className="whitespace-pre-line break-words">{content}</p>;

  const escape = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const ordered = [...named].sort((a, b) => b.name.length - a.name.length);
  const re = new RegExp(`(@(?:${ordered.map((p) => escape(p.name)).join('|')}))`, 'g');
  const parts = content.split(re);

  return (
    <p className="whitespace-pre-line break-words">
      {parts.map((part, i) => {
        const person = part.startsWith('@') ? named.find((p) => `@${p.name}` === part) : null;
        if (!person) return <span key={i}>{part}</span>;
        const everyone = person.id === EVERYONE;
        // Discord-style chip: tinted at rest, solid on hover. Only a person opens a profile.
        return (
          <button
            key={i}
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              if (!everyone) onOpen?.(person, e.currentTarget);
            }}
            className={`inline-flex items-center px-1 rounded font-semibold align-baseline transition-colors ${everyone ? 'cursor-default' : 'cursor-pointer'} ${
              isUser
                ? 'bg-[rgb(var(--accent-rgb)/0.15)] text-[var(--accent)] hover:bg-[var(--accent)] hover:text-white'
                : 'bg-[var(--accent-tint)] text-[var(--accent)] hover:bg-[var(--accent)] hover:text-white'
            }`}
          >
            {part}
          </button>
        );
      })}
    </p>
  );
}
