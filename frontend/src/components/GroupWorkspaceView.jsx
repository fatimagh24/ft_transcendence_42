import { Fragment, useState, useRef, useEffect, useLayoutEffect, useMemo } from 'react';
import Avatar from './common/Avatar';
import Sidebar from './common/Sidebar';
import NotificationMenu from './common/NotificationMenu';
import PublicProfilePopover from './profile/PublicProfilePopover';
import ConfirmDialog from './common/ConfirmDialog';
import Toast from './common/Toast';
import Select from './common/Select';
import Modal from './common/Modal';
import MemberActions from './groups/MemberActions';
import MemberRow from './groups/MemberRow';
import { MentionPicker, MentionText, mentionAtCaret, matchMembers, mentionIdsIn, mentionsUser } from './groups/Mentions';
import { isLeaderOrOwner } from '../utils/groupPermissions';
import LeaveGroupDialog from './groups/LeaveGroupDialog';
import DateField from './common/DateField';
import TimeField from './common/TimeField';
import CharCount from './common/CharCount';
import FilesCounter from './groups/FilesCounter';
import { IMAGE_ACCEPT, IMAGE_HINT, prepareImage } from './common/ImageUpload';
import readFileBytes from '../utils/readFile';
import { LIMITS, FILE_ACCEPT } from '../data/limits';
import { CheckSquare, MessageSquare, FolderOpen, Users2, ArrowLeft, Plus, Send, Paperclip, Image as ImageIcon, FileText, Check, CheckCircle2, X, RotateCcw, Settings, Menu, Pencil, Trash2, CalendarDays, LogOut, Reply, Download, WifiOff, Loader2 } from 'lucide-react';
import { getGroupMembers } from '../data/members';
import { accentOf, recheckGroup } from '../data/groups';
import { fetchTasksForGroup, createTask, updateTask, deleteTask, isTaskDone, TASK_STATUS } from '../data/tasks';
import useAsync from '../utils/useAsync';
import ErrorState from './common/ErrorState';
import { ListRowSkeleton, MessageSkeleton } from './common/Skeleton';
import { can } from '../utils/taskPermissions';
import { useThread } from '../data/messages';
import { onConnectionChange, onGroupMessages, onGroupPresence, onGroupTasks, onNotifications, useSocketConnected } from '../services/socket';
import { setOnScreen } from '../data/notifications';
import { fetchFiles, uploadToGroup, deleteFile, formatBytes, fileProblem } from '../data/files';
import { dayKey, formatClockTime, formatDay, formatDueDate, pad } from '../utils/formatTime';
import { goTo } from '../utils/navigate';
import { clickable } from '../utils/clickable';
import useEscape from '../utils/useEscape';
import { sortTasks, sortByName, sortMembers } from '../utils/sort';
import { initialsOf } from '../utils/initials';
import uuid from '../utils/uuid';

// A new deadline starts at end of the working day; the leader adjusts it.
const DEFAULT_DEADLINE_TIME = '17:00';

export default function GroupWorkspaceView({
  onBack,
  onNavigate,
  onSignOut,
  onOpenProfile,
  onOpenSettings,
  onOpenGroupSettings,
  onOpenPublicProfile,
  onGroupRemoved,
  currentUser,
  group
}) {
  // Mobile sidebar drawer

  // Popover state for profile preview
  const [activePopover, setActivePopover] = useState(null);

  const handleOpenPopover = (user, currentTarget) => {
    // Clicking the same person again closes it (WS-09).
    if (activePopover && activePopover.user?.id === user?.id) {
      setActivePopover(null);
      return;
    }
    setActivePopover({ user, anchorEl: currentTarget });
  };

  // Group members list (GEN-16: async). A bump of `rosterVersion` after a
  // promote, demote or kick re-reads it.
  const [rosterVersion, setRosterVersion] = useState(0);
  const membersQuery = useAsync(() => getGroupMembers(group?.id, group), [group?.id, rosterVersion]);
  const memberList = membersQuery.data || [];
  // Assignee options, keyed by member id (contract §2.1). Memoised on the
  // loaded list, not rebuilt per render: a fresh options array would re-run
  // the picker's positioning effect (and reset its highlighted row) on every
  // keystroke in the chat composer.
  const [leaveOpen, setLeaveOpen] = useState(false);

  // Tasks state. Role comes from membership only; every task control asks
  // `can(role, action, task, meId)` (WS-17).
  const role = group.membership?.role;
  const isLeader = isLeaderOrOwner(role);
  const meId = currentUser?.id;
  // Contract §8.1: every message carries its author; this is me.
  const meAuthor = {
    id: meId,
    name: currentUser.name,
    initials: initialsOf(currentUser.name),
    avatarUrl: currentUser?.avatarUrl || null,
    deleted: false,
    kind: 'USER'
  };

  // A write puts the server's answer into the board. A refused one means the
  // board may be out of date (the task is gone, a role changed): load it again.
  const tasksQuery = useAsync(() => fetchTasksForGroup(group.id), [group.id]);
  const tasks = tasksQuery.data || [];
  const putTask = (task) =>
    tasksQuery.setData((board) => [task, ...(board || []).filter((t) => t.id !== task.id)]);
  const taskFailed = (err, fallback) => {
    showToast(err.message || fallback, 'danger');
    if (err.status) tasksQuery.retry();
  };

  // Live updates (contract §8.3). A tasks frame only says something changed:
  // the board loads again (each viewer's deadlines are private). A presence
  // frame patches that person's row; the chat avatars read the roster. A
  // system line (joined, left, removed, new owner) loads the roster and the
  // group again. FILE_ADDED / FILE_REMOVED of this group reload the Files panel.
  // Something may have been missed while there was no connection, so all three
  // lists load again after it (the thread does the same). Removed from the
  // group, or the group is gone: with the fresh group the shell leaves this page.
  const connected = useSocketConnected();
  useEffect(() => {
    const reloadRoster = () => setRosterVersion((v) => v + 1);
    const offs = [
      onConnectionChange((on) => {
        if (!on) return;
        tasksQuery.retry();
        filesQuery.retry();
        reloadRoster();
      }),
      onGroupTasks(group.id, () => tasksQuery.retry()),
      onGroupPresence(group.id, ({ userId, presence }) =>
        membersQuery.setData((list) => list && list.map((m) => (m.id === userId ? { ...m, presence } : m)))
      ),
      onGroupMessages(group.id, (message) => {
        if (message.type !== 'system') return;
        reloadRoster();
        recheckGroup(group.id);
      }),
      onNotifications((n) => {
        if (n.type === 'MEMBER_REMOVED' || n.type === 'GROUP_DELETED') recheckGroup(group.id);
        else if ((n.type === 'FILE_ADDED' || n.type === 'FILE_REMOVED') && n.groupId === group.id) filesQuery.retry();
      })
    ];
    return () => offs.forEach((off) => off());
  }, [group.id]);

  // The composers count only near the cap (WS-04: from 75%); `MESSAGE_COUNT_FROM`
  // is both when the counter appears and when the input reserves room for it.
  const MESSAGE_COUNT_FROM = Math.ceil(LIMITS.MESSAGE_MAX * 0.75);

  // Composer keys (WS-06): Enter sends, Shift+Enter is a newline. The textarea
  // grows with its content up to a cap, then scrolls; `autoGrow` runs on every
  // change and after a send resets the height.
  const COMPOSER_MAX_PX = 160;
  const autoGrow = (el) => {
    if (!el) return;
    el.style.height = 'auto';
    // scrollHeight leaves out the border, and a box-sizing: border-box height
    // includes it, so without the correction the last line always overflowed
    // by the border width and the bar showed from the first keystroke.
    const border = el.offsetHeight - el.clientHeight;
    const wanted = el.scrollHeight + border;
    el.style.height = `${Math.min(wanted, COMPOSER_MAX_PX)}px`;
  };
  const sendOnEnter = (send) => (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      send();
    }
  };

  // One task form for Add and Edit (WS-16): `taskModal` is null, or
  // { task: null } for Add, or { task } for Edit with the fields prefilled.
  const [taskModal, setTaskModal] = useState(null);
  // "Everyone" (value '' -> assignee null, N-13) is pinned first; each member
  // shows their open-task count against the cap (N-12) so the leader sees it
  // before submitting. Rebuilt when the board changes, not per keystroke.
  const assigneeOptions = useMemo(() => {
    const openCount = (id) =>
      tasks.filter((t) => t.id !== taskModal?.task?.id && !isTaskDone(t) && t.assignee?.id === id).length;
    // A task stays with somebody who left the group until a leader moves it.
    const holder = taskModal?.task?.assignee;
    const gone = holder && membersQuery.data && !memberList.some((m) => m.id === holder.id);
    return [
      { value: '', label: 'Everyone' },
      ...(gone ? [{ value: holder.id, label: `${holder.name} (left the group)` }] : []),
      ...sortByName(memberList).map((m) => ({
        value: m.id,
        label: `${m.name} (${m.role}) · ${openCount(m.id)}/${LIMITS.TASKS_PER_PERSON_MAX}`
      }))
    ];
  }, [membersQuery.data, tasksQuery.data, taskModal?.task]);
  const [taskForm, setTaskForm] = useState({ title: '', assigneeId: '', date: '', time: DEFAULT_DEADLINE_TIME });
  const [taskFormError, setTaskFormError] = useState(null);
  // Typing in a field takes its error away; the rest stays.
  const editTaskForm = (field, changes) => {
    setTaskForm((f) => ({ ...f, ...changes }));
    setTaskFormError((e) => (e?.field === field ? null : e));
  };
  // Read-only task view (N-04): the task being looked at, or null.
  const [viewTask, setViewTask] = useState(null);
  const [taskSaving, setTaskSaving] = useState(false);
  const [finishTarget, setFinishTarget] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);

  const [lightboxImage, setLightboxImage] = useState(null);
  useEscape(Boolean(lightboxImage), () => setLightboxImage(null));
  const [toastMessage, setToastMessage] = useState(null);

  const showToast = (msg, variant = 'success') => {
    setToastMessage({ text: msg, variant });
  };

  // The conversation: history, live messages, sending (data/messages.js).
  const thread = useThread(group.id);
  const { messages } = thread;

  // Composer state
  const [inputText, setInputText] = useState('');
  const chatInputRef = useRef(null);
  const chatBottomRef = useRef(null);

  // The thread follows the conversation while you are at its end; while you read
  // further up it stays where it is. An older page on top keeps the message you
  // were looking at in its place. Scrolls the list itself, not `scrollIntoView`:
  // that also scrolls every ancestor, so on a phone it dragged the whole page.
  const atEnd = useRef(true);
  const firstShown = useRef(null); // { id, top } of the first message of the last render
  const onThreadScroll = (e) => {
    const list = e.currentTarget;
    atEnd.current = list.scrollHeight - list.scrollTop - list.clientHeight < 80;
  };
  const handleLoadOlder = () => thread.loadOlder().catch((err) => showToast(err.message, 'danger'));

  // Exactly one section shows on the right at a time; null means nothing —
  // the conversation takes the full width.
  const [rightPanel, setRightPanel] = useState(null); // 'tasks' | 'files' | 'members' | null
  // The bell reads what is on screen: a row about it is read at once, with no sound.
  useEffect(() => {
    setOnScreen({ groupId: group.id, panel: rightPanel });
    return () => setOnScreen(null);
  }, [group.id, rightPanel]);

  // `rightPanel` too: below xl a panel hides the chat, and a hidden list cannot scroll.
  useLayoutEffect(() => {
    const list = chatBottomRef.current?.parentElement;
    if (!list) return;
    const topOf = (id) => list.querySelector(`[data-msg-id="${id}"]`)?.offsetTop;
    const was = firstShown.current;
    const now = messages[0]?.id;
    const moved = was && was.id !== now ? topOf(was.id) : undefined;
    if (moved !== undefined) list.scrollTop += moved - was.top;
    else if (atEnd.current) list.scrollTop = list.scrollHeight;
    firstShown.current = now ? { id: now, top: topOf(now) } : null;
  }, [messages, rightPanel]);

  // Phone: the section rail is gone and this menu replaces it, plus the gear.
  // It has to live in both the chat header and the panel header, because
  // opening a panel hides the chat (and its header) at this width.
  const [navMenuOpen, setNavMenuOpen] = useState(false);

  // Wide screens (xl): the panel's left edge drags wider, over the chat. The
  // chat keeps its width underneath, and a strip of it always stays visible so
  // the edge is easy to grab again. Closing the panel resets the width.
  const PANEL_MIN = 288; // xl:w-72, the default width
  const CHAT_STRIP = 160;
  const PANEL_STEP = 32; // one arrow-key press
  const chatRef = useRef(null);
  const panelRef = useRef(null);
  const [panelWidth, setPanelWidth] = useState(PANEL_MIN);
  const [panelDragging, setPanelDragging] = useState(false);
  const clampPanel = (width) => {
    const chat = chatRef.current?.getBoundingClientRect();
    const panel = panelRef.current?.getBoundingClientRect();
    const max = chat && panel ? panel.right - chat.left - CHAT_STRIP : PANEL_MIN;
    return Math.round(Math.max(PANEL_MIN, Math.min(width, max)));
  };
  useEffect(() => {
    if (!rightPanel) setPanelWidth(PANEL_MIN);
  }, [rightPanel]);
  // A window made smaller must not let the panel swallow the chat strip.
  useEffect(() => {
    const onResize = () => setPanelWidth((width) => clampPanel(width));
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);
  const startPanelDrag = (e) => {
    if (e.button !== 0) return;
    e.preventDefault();
    const handle = e.currentTarget;
    handle.setPointerCapture(e.pointerId);
    const startX = e.clientX;
    const startWidth = panelWidth;
    setPanelDragging(true);
    const move = (ev) => setPanelWidth(clampPanel(startWidth + startX - ev.clientX));
    const end = () => {
      setPanelDragging(false);
      handle.removeEventListener('pointermove', move);
      handle.removeEventListener('pointerup', end);
      handle.removeEventListener('pointercancel', end);
    };
    handle.addEventListener('pointermove', move);
    handle.addEventListener('pointerup', end);
    handle.addEventListener('pointercancel', end);
  };
  const onPanelHandleKey = (e) => {
    const delta = { ArrowLeft: PANEL_STEP, ArrowRight: -PANEL_STEP }[e.key];
    if (!delta) return;
    e.preventDefault();
    setPanelWidth((width) => clampPanel(width + delta));
  };

  // The pickers speak local "YYYY-MM-DD" + "HH:MM"; the data layer holds ISO
  // UTC (contract §1.4).
  const isoToParts = (iso) => {
    const d = iso ? new Date(iso) : null;
    if (!d || isNaN(d.getTime())) return { date: '', time: DEFAULT_DEADLINE_TIME };
    return { date: dayKey(d), time: `${pad(d.getHours())}:${pad(d.getMinutes())}` };
  };
  const partsToDate = (date, time) => {
    if (!date) return null;
    const [y, m, d] = date.split('-').map(Number);
    const [hh, mm] = String(time || '00:00').split(':').map(Number);
    return new Date(y, m - 1, d, hh || 0, mm || 0);
  };

  const openTaskModal = (task = null) => {
    setTaskForm({
      title: task?.title || '',
      // Editing keeps the task's assignee, Everyone included; a new task starts on me.
      assigneeId: task ? task.assignee?.id || '' : meId,
      ...isoToParts(task?.dueAt)
    });
    setTaskFormError(null);
    setTaskModal({ task });
  };

  // A deadline cannot already be over (WS-15). Checked live under the field
  // and again on submit, so the clock ticking past it while the form is open
  // still gets caught. An overdue deadline the leader has not touched is left
  // alone so the title can still be edited.
  const deadlineChanged = (() => {
    if (!taskModal?.task) return true;
    const orig = isoToParts(taskModal.task.dueAt);
    return orig.date !== taskForm.date || orig.time !== taskForm.time;
  })();
  const deadlineDate = partsToDate(taskForm.date, taskForm.time);
  const deadlineError =
    deadlineChanged && deadlineDate && deadlineDate.getTime() <= Date.now()
      ? 'The deadline has already passed. Pick a later date or time.'
      : null;

  // Add and Edit share one submit; an edit sends only what changed.
  const handleSaveTask = async (e) => {
    e.preventDefault();
    if (!taskModal || taskSaving || deadlineError || !deadlineDate) return;
    const { task } = taskModal;
    const title = taskForm.title.trim();
    const assigneeId = taskForm.assigneeId || null;
    const dueAt = deadlineDate.toISOString();
    setTaskSaving(true);
    try {
      if (task) {
        const patch = {};
        if (title !== task.title) patch.title = title;
        if (assigneeId !== (task.assignee?.id || null)) patch.assigneeId = assigneeId;
        if (deadlineChanged) patch.dueAt = dueAt;
        putTask(await updateTask(group.id, task.id, patch));
        showToast('Task updated');
      } else {
        putTask(await createTask(group.id, { title, assigneeId, dueAt }));
        showToast('Task created');
      }
      setTaskModal(null);
    } catch (err) {
      // A field error (the per-person cap) lands under its field, anything else above the buttons.
      if (err.status) tasksQuery.retry();
      setTaskFormError({ field: err.field || null, message: err.message || 'Could not save the task' });
    } finally {
      setTaskSaving(false);
    }
  };

  // Reopen is the undo of Finish: no confirm, straight back to In progress.
  const handleReopenTask = async (task) => {
    if (!task || !can(role, 'reopen', task, meId)) return;
    try {
      putTask(await updateTask(group.id, task.id, { status: TASK_STATUS.IN_PROGRESS }));
      showToast(`Reopened "${task.title}"`, 'neutral');
    } catch (err) {
      taskFailed(err, 'Could not reopen the task');
    }
  };

  // Finish confirms, then DONE; Reopen above undoes it.
  const handleFinishTask = async () => {
    const task = finishTarget;
    setFinishTarget(null);
    if (!task || !can(role, 'finish', task, meId)) return;
    try {
      putTask(await updateTask(group.id, task.id, { status: TASK_STATUS.DONE }));
      showToast(`Finished "${task.title}"`);
    } catch (err) {
      taskFailed(err, 'Could not finish the task');
    }
  };

  const handleDeleteTask = async () => {
    const task = deleteTarget;
    setDeleteTarget(null);
    if (!task || !can(role, 'delete', task, meId)) return;
    try {
      await deleteTask(group.id, task.id);
      tasksQuery.setData((board) => (board || []).filter((t) => t.id !== task.id));
      showToast(`Deleted "${task.title}"`, 'danger');
    } catch (err) {
      taskFailed(err, 'Could not delete the task');
    }
  };

  // Reply target (WS-11): the message being quoted, or null.
  const [replyTo, setReplyTo] = useState(null);
  // Phone: long-press opens this sheet; it holds the message it was opened on.
  const [actionSheetMsg, setActionSheetMsg] = useState(null);
  useEscape(Boolean(actionSheetMsg), () => setActionSheetMsg(null));
  // Phone gestures on a message row (WS-11): hold ~450 ms for the sheet, or
  // swipe right past SWIPE_PX to reply straight away. The row follows the
  // finger (transform set directly, no re-render per move); a move of more
  // than 10 px cancels the hold so a scroll or swipe never opens the sheet.
  const SWIPE_PX = 64;
  const longPressTimer = useRef(null);
  const gesture = useRef(null); // { el, x, y, dx }
  const startLongPress = (msg) => (e) => {
    if (e.pointerType === 'mouse' || !canReplyTo(msg)) return;
    gesture.current = { el: e.currentTarget, x: e.clientX, y: e.clientY, dx: 0 };
    longPressTimer.current = setTimeout(() => setActionSheetMsg(msg), 450);
  };
  const moveGesture = (e) => {
    const g = gesture.current;
    if (!g) return;
    const dx = e.clientX - g.x;
    const dy = e.clientY - g.y;
    if (Math.abs(dx) > 10 || Math.abs(dy) > 10) clearTimeout(longPressTimer.current);
    // Only a rightward, mostly horizontal drag moves the row.
    g.dx = dx > 0 && Math.abs(dx) > Math.abs(dy) ? Math.min(dx, SWIPE_PX + 24) : 0;
    g.el.style.transform = g.dx ? `translateX(${g.dx}px)` : '';
    g.el.style.transition = '';
  };
  const endGesture = (msg) => () => {
    clearTimeout(longPressTimer.current);
    const g = gesture.current;
    if (!g) return;
    gesture.current = null;
    g.el.style.transition = 'transform 150ms ease-out';
    g.el.style.transform = '';
    if (g.dx >= SWIPE_PX) beginReply(msg);
  };
  const cancelLongPress = endGesture(null);

  // Tapping a quote jumps to the quoted message and flashes it. Scrolls the
  // list itself, not scrollIntoView, which also drags the page (WS-03).
  const [highlightId, setHighlightId] = useState(null);
  const jumpToMessage = (id) => {
    const list = chatBottomRef.current?.parentElement;
    const el = list?.querySelector(`[data-msg-id="${id}"]`);
    if (!list || !el) return;
    list.scrollTo({ top: el.offsetTop - list.offsetTop - 16, behavior: 'smooth' });
    setHighlightId(id);
    setTimeout(() => setHighlightId((v) => (v === id ? null : v)), 1500);
  };
  // Every reply entry point (hover button, swipe, long-press sheet) lands
  // here. A message the server never took cannot be quoted: it has no id yet.
  const canReplyTo = (msg) => Boolean(msg) && !msg.pending && !msg.failed;
  const beginReply = (msg) => {
    if (!canReplyTo(msg)) return;
    setReplyTo(msg);
    setActionSheetMsg(null);
    chatInputRef.current?.focus();
  };

  // Attachments wait in a strip above the composer until Send (WS-38).
  // { key, file, kind: 'file' | 'image', blob, url, reading }: blob is the copy
  // in memory that gets uploaded, url shows it; reading is true until both are
  // there (N-20).
  const [pendingAttachments, setPendingAttachments] = useState([]);
  const removePending = (key) => setPendingAttachments((prev) => prev.filter((a) => a.key !== key));

  const chatFileInputRef = useRef(null);
  const chatImageInputRef = useRef(null);

  const handlePickChatFiles = async (event) => {
    const input = event.target;
    const chosen = Array.from(input.files || []);
    if (chosen.length === 0) return;
    // Type and size are checked at pick time (N-38) so a bad file never gets
    // a chip; `uploadFile` runs the same check again for a dragged file.
    const problems = chosen.map(fileProblem);
    const picked = chosen.filter((_, i) => !problems[i]);
    let firstProblem = problems.find(Boolean)?.message || '';
    // Bytes are read now, not at send: on Android the File handle can stop
    // working any time after the pick (run 31). The chip shows while it reads.
    const stamp = Date.now();
    const chips = picked.map((file, i) => ({ key: `${stamp}-${i}`, file, kind: 'file', url: null, reading: true }));
    setPendingAttachments((prev) => [...prev, ...chips]);
    for (const chip of chips) {
      try {
        const blob = await readFileBytes(chip.file);
        const url = URL.createObjectURL(blob);
        setPendingAttachments((prev) => prev.map((a) => (a.key === chip.key ? { ...a, blob, url, reading: false } : a)));
      } catch (err) {
        firstProblem = firstProblem || err.message;
        removePending(chip.key);
      }
    }
    // Cleared only after every read: clearing first revokes the Files on Android.
    input.value = '';
    if (firstProblem) showToast(firstProblem, 'danger');
  };

  const handlePickChatImages = async (event) => {
    const input = event.target;
    const chosen = Array.from(input.files || []);
    if (chosen.length === 0) return;
    // Every chip shows at once as a skeleton (N-20), then each file is decoded
    // one at a time — a batch of phone photos decoded together is what runs a
    // phone out of memory. A file the browser cannot draw drops its chip and
    // reports once; Send waits until nothing is still reading.
    const stamp = Date.now();
    const chips = chosen.map((file, i) => ({ key: `${stamp}-${i}`, file, kind: 'image', url: null, reading: true }));
    setPendingAttachments((prev) => [...prev, ...chips]);
    let firstProblem = '';
    for (const chip of chips) {
      const prepared = await prepareImage(chip.file);
      if (prepared.error) {
        firstProblem = firstProblem || prepared.error;
        removePending(chip.key);
        continue;
      }
      setPendingAttachments((prev) => prev.map((a) => (a.key === chip.key ? { ...a, blob: prepared.blob, url: prepared.url, reading: false } : a)));
    }
    // Cleared only after every read: clearing first revokes the Files on Android.
    input.value = '';
    if (firstProblem) showToast(firstProblem, 'danger');
  };

  // "@" opens the member picker (N-19): `mention` is the query under the
  // caret, `mentionIndex` the highlighted row. Picking writes "@Name " into
  // the text; the ids go out with the send, resolved from the names still there.
  const [mention, setMention] = useState(null);
  const [mentionIndex, setMentionIndex] = useState(0);
  const mentionMatches = mention ? matchMembers(memberList, mention.query, 6, isLeader) : [];
  const updateMention = (el) => {
    const next = mentionAtCaret(el.value, el.selectionStart ?? el.value.length);
    setMention(next);
    if (!next) setMentionIndex(0);
  };
  const pickMention = (member) => {
    const el = chatInputRef.current;
    if (!el || !mention) return;
    const caret = el.selectionStart ?? inputText.length;
    const next = `${inputText.slice(0, mention.start)}@${member.name} ${inputText.slice(caret)}`;
    setInputText(next);
    setMention(null);
    setMentionIndex(0);
    const pos = mention.start + member.name.length + 2;
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(pos, pos);
      autoGrow(el);
    });
  };
  const onComposerKeyDown = (e) => {
    if (mention) {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        const n = mentionMatches.length;
        if (n) setMentionIndex((i) => (e.key === 'ArrowDown' ? (i + 1) % n : (i - 1 + n) % n));
        return;
      }
      if ((e.key === 'Enter' || e.key === 'Tab') && mentionMatches[mentionIndex]) {
        e.preventDefault();
        pickMention(mentionMatches[mentionIndex]);
        return;
      }
      if (e.key === 'Escape') {
        e.preventDefault();
        setMention(null);
        return;
      }
    }
    sendOnEnter(handleSendMessage)(e);
  };
  // Everyone who can be named in this thread: the roster plus each author.
  const peopleById = useMemo(() => {
    const map = {};
    memberList.forEach((m) => (map[m.id] = m));
    messages.forEach((m) => { if (m.author?.id && !map[m.author.id]) map[m.author.id] = m.author; });
    return map;
  }, [memberList, messages]);

  const stillReading = pendingAttachments.some((a) => a.reading);
  const canSend = (inputText.trim() || pendingAttachments.length > 0) && inputText.length <= LIMITS.MESSAGE_MAX && !stillReading;

  const handleRetrySend = (msg) => {
    atEnd.current = true;
    thread.resend(msg);
  };

  const handleLeaveWorkspace = () => onBack && onBack();

  const handleOpenGroupSettings = () => {
    if (onOpenGroupSettings) onOpenGroupSettings(group);
    else goTo(`/groups/${group?.id}/settings`);
  };


  // One send posts every queued attachment as its own bare message, then the
  // text (which carries the reply). Each goes on screen at once as a dimmed
  // local copy, is swapped for the server's echo (same `clientId`), and turns
  // into "Not sent · Retry" when it is refused or there is no connection.
  const handleSendMessage = (e) => {
    e?.preventDefault();
    if (!canSend) return;
    const trimmed = inputText.trim();
    const now = new Date().toISOString();

    const locals = pendingAttachments.map((a) => ({
      id: uuid(),
      groupId: group.id,
      author: meAuthor,
      time: now,
      type: a.kind,
      content: '',
      mentions: [],
      replyTo: null,
      file: a.kind === 'file' ? { id: null, name: a.file.name, sizeBytes: a.file.size, url: a.url } : null,
      image: a.kind === 'image' ? { id: null, url: a.url, title: a.file.name } : null,
      attachment: a,
      pending: true,
      failed: false
    }));
    locals.forEach((m) => (m.clientId = m.id));
    if (trimmed) {
      const clientId = uuid();
      locals.push({
        id: clientId,
        clientId,
        groupId: group.id,
        author: meAuthor,
        time: now,
        type: 'text',
        content: trimmed,
        mentions: mentionIdsIn(trimmed, memberList, isLeader),
        replyTo: replyTo ? { id: replyTo.id } : null,
        file: null,
        image: null,
        attachment: null,
        pending: true,
        failed: false
      });
    }

    atEnd.current = true;
    thread.send(locals);
    setPendingAttachments([]);
    setReplyTo(null);
    setMention(null);
    setInputText('');
    if (chatInputRef.current) chatInputRef.current.style.height = 'auto';
  };


  // The Files panel (contract §9): the leaders' material, PANEL entries only;
  // chat attachments live in the thread. A file's url dies after 15 minutes,
  // so the list loads again at every opening of the panel and every 10
  // minutes while it stays open.
  const filesQuery = useAsync(() => fetchFiles(group.id), [group.id]);
  const files = (filesQuery.data || []).filter((f) => f.source === 'PANEL');
  const fileInputRef = useRef(null);
  const [removeFileTarget, setRemoveFileTarget] = useState(null);
  // Picked files show at once as rows with a progress bar and a cancel X
  // (N-20); a finished one is replaced by the server's record.
  const [uploadingFiles, setUploadingFiles] = useState([]);
  const patchUploading = (key, patch) =>
    setUploadingFiles((prev) => prev.map((r) => (r.key === key ? { ...r, ...patch } : r)));

  // `read` is { blob } or { error }: every File is read before the input is
  // cleared (clearing first revokes the Files on Android).
  const readForUpload = (file) => {
    const problem = fileProblem(file);
    if (problem) return Promise.resolve({ error: problem });
    return readFileBytes(file).then((blob) => ({ blob }), (error) => ({ error }));
  };

  const uploadPanelFile = async (row, read) => {
    try {
      if (read.error) throw read.error;
      const record = await uploadToGroup(group.id, {
        blob: read.blob,
        name: row.name,
        source: 'PANEL',
        signal: row.controller.signal,
        onProgress: (progress) => patchUploading(row.key, { progress })
      });
      filesQuery.setData((list) => [record, ...(list || []).filter((f) => f.id !== record.id)]);
      return { ok: true };
    } catch (err) {
      return { ok: false, cancelled: err.name === 'AbortError', message: err.message };
    } finally {
      setUploadingFiles((prev) => prev.filter((r) => r.key !== row.key));
    }
  };

  const handleUploadFiles = async (event) => {
    if (!isLeader) return;
    const input = event.target;
    const picked = Array.from(input.files || []);
    if (picked.length === 0) return;
    const rows = picked.map((file) => ({
      key: uuid(),
      name: file.name,
      sizeBytes: file.size,
      progress: 0,
      controller: new AbortController()
    }));
    setUploadingFiles((prev) => [...prev, ...rows]);
    const reads = await Promise.all(picked.map(readForUpload));
    input.value = '';
    // All at once, each with its own bar.
    const results = await Promise.all(rows.map((row, i) => uploadPanelFile(row, reads[i])));
    const added = results.filter((r) => r.ok).length;
    const problem = results.find((r) => !r.ok && !r.cancelled);
    if (problem) showToast(problem.message || 'Could not add the file', 'danger');
    else if (added) showToast(added === 1 ? `Added ${picked[results.findIndex((r) => r.ok)].name}` : `Added ${added} files`);
  };

  useEffect(() => {
    if (rightPanel !== 'files') return undefined;
    filesQuery.retry();
    const timer = setInterval(filesQuery.retry, 10 * 60 * 1000);
    return () => clearInterval(timer);
  }, [rightPanel]);

  const handleRemoveFile = async () => {
    const target = removeFileTarget;
    setRemoveFileTarget(null);
    if (!target) return;
    try {
      await deleteFile(group.id, target.id);
      filesQuery.setData((list) => (list || []).filter((f) => f.id !== target.id));
      showToast(`Removed ${target.name}`, 'danger');
    } catch (err) {
      showToast(err.message, 'danger');
      if (err.status) filesQuery.retry();
    }
  };

  const SECTIONS = [
    { key: 'chat', label: 'Chat', icon: MessageSquare, count: 0 },
    // Only what is on my plate: open tasks assigned to me or to Everyone,
    // the same count as the Home badge (author's note, run 29).
    {
      key: 'tasks',
      label: 'Tasks',
      icon: CheckSquare,
      count: tasks.filter((t) => !isTaskDone(t) && (t.assignee === null || t.assignee?.id === currentUser.id)).length
    },
    { key: 'files', label: 'Files', icon: FolderOpen, count: files.length },
    { key: 'members', label: 'Members', icon: Users2, count: memberList.length }
  ];

  const activeSectionLabel = SECTIONS.find((x) => x.key === rightPanel)?.label || 'Panel';

  // Picking a section takes the right panel over; picking it again, or Chat,
  // closes it.
  const openSection = (key) => setRightPanel(key === 'chat' || rightPanel === key ? null : key);

  // Every square icon control in the workspace header row — bell, burger, gear.
  // They used to be a mix of bordered squares and glass pills sitting next to
  // each other. The display class stays at the call site because each one is
  // shown at a different width; everything else is shared so they cannot drift.
  const ICON_BTN =
    'shrink-0 w-11 h-11 rounded-xl border border-[var(--border)] bg-[var(--bg-card)] ' +
    'hover:bg-[var(--bg-hover)] text-[var(--text-primary)] transition-colors ' +
    'items-center justify-center cursor-pointer';
  const bellButtonClass = `relative flex ${ICON_BTN}`;

  // The section list for every width below lg, where the rail is hidden.
  // Rendered twice (chat header, panel header). Kept as a local function
  // rather than a second component file so the section list, openSection and
  // isLeader stay the single source they already are.
  const renderNavMenu = () => (
    <div className="relative lg:hidden">
      <button
        type="button"
        onClick={() => setNavMenuOpen((v) => !v)}
        aria-haspopup="menu"
        aria-expanded={navMenuOpen}
        aria-label="Workspace menu"
        className={`flex ${ICON_BTN}`}
      >
        <Menu size={18} />
      </button>

      {navMenuOpen && (
        <>
          <div
            className="fixed inset-0 z-[90]"
            onClick={() => setNavMenuOpen(false)}
            aria-hidden="true"
          />
          <div
            role="menu"
            aria-label="Workspace sections"
            className="absolute right-0 top-full mt-2 w-56 z-[100] rounded-2xl border border-[var(--border)] bg-[var(--bg-card)] shadow-[var(--shadow-popover)] p-1.5 animate-in fade-in slide-in-from-top-2 duration-150"
          >
            {SECTIONS.map((s) => {
              const Icon = s.icon;
              const active = s.key === 'chat' ? rightPanel === null : rightPanel === s.key;
              return (
                <button
                  key={s.key}
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    openSection(s.key);
                    setNavMenuOpen(false);
                  }}
                  className={`w-full flex items-center gap-3 px-3 py-2.5 min-h-[44px] rounded-xl text-sm font-semibold transition-colors cursor-pointer ${
                    active
                      ? 'bg-[var(--accent-tint)] text-[var(--accent)]'
                      : 'text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  <Icon size={17} className="shrink-0" />
                  <span>{s.label}</span>
                </button>
              );
            })}

            <div className="my-1.5 border-t border-[var(--border)]" />
            {isLeader && (
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setNavMenuOpen(false);
                  handleOpenGroupSettings();
                }}
                className="w-full flex items-center gap-3 px-3 py-2.5 min-h-[44px] rounded-xl text-sm font-semibold text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
              >
                <Settings size={17} className="shrink-0" />
                <span>Group settings</span>
              </button>
            )}
            {/* Red, for every role (WS-35) */}
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setNavMenuOpen(false);
                setLeaveOpen(true);
              }}
              className="w-full flex items-center gap-3 px-3 py-2.5 min-h-[44px] rounded-xl text-sm font-semibold text-[var(--danger)] hover:bg-[var(--danger-tint)] transition-colors cursor-pointer"
            >
              <LogOut size={17} className="shrink-0" />
              <span>Leave group</span>
            </button>
          </div>
        </>
      )}
    </div>
  );


  const closeRightPanel = () => setRightPanel(null);

  // Filter tasks into In Progress and Done
  // Own tasks first, then alphabetical (WS-24). Sorted at render time so the
  // board's stored order is still whatever the API returns.
  // Leaders above members with a divider between (WS-29), alphabetical inside
  // each group (WS-30). Presence tiers join the sort in 4.2.
  const sortedMembers = sortMembers(memberList);

  // The role is the section heading above the rows, so it is not repeated on
  // every row underneath it (WS-29).
  const renderMemberGroup = (label, rows) => {
    if (rows.length === 0) return null;
    return (
      <>
        <p className="px-2 pt-0.5 pb-1.5 text-[10px] font-bricolage font-bold uppercase tracking-[0.08em] text-[var(--text-muted)]">
          {label}
        </p>
        {rows.map((m) => (
          <MemberRow
            key={m.id || m.name}
            member={m}
            meId={meId}
            badge="ownerOnly"
            onOpenProfile={handleOpenPopover}
            action={
              /* Kick only, never on yourself (WS-31); roles change in settings.
                 MemberActions gates by role: a leader kicks members, the owner kicks anyone. */
              m.id !== meId && (
                <MemberActions
                  groupId={group.id}
                  member={m}
                  viewerRole={role}
                  size="xs"
                  kickOnly
                  onChanged={() => setRosterVersion((v) => v + 1)}
                  onToast={(t) => showToast(t.text, t.variant)}
                />
              )
            }
          />
        ))}
      </>
    );
  };

  const inProgressTasks = sortTasks(tasks.filter((t) => !isTaskDone(t)), currentUser);
  const doneTasks = sortTasks(tasks.filter(isTaskDone), currentUser);

  // One card for both columns (WS-14): no status label; the buttons say what
  // the viewer may do. A column shows about three cards and scrolls the rest
  // behind a fade (WS-12).
  const TASK_COLUMN_MAX = 'max-h-[19.5rem]';
  // Per column: does the list have more below the fold? The fade at the
  // bottom shows only then and goes away once scrolled to the end. Measured
  // after a commit and on scroll, never from the ref callback: a setState in
  // an inline ref runs inside every commit, and a column whose height depends
  // on its sibling (Done fills the rest) could flip the answer each pass until
  // React gave up ("Maximum update depth exceeded" on Reopen, Run 44).
  const [taskOverflow, setTaskOverflow] = useState({});
  const taskColumnRefs = useRef({});
  const measureTaskColumn = (label) => {
    const el = taskColumnRefs.current[label];
    if (!el) return;
    const more = el.scrollHeight - el.scrollTop - el.clientHeight > 2;
    setTaskOverflow((prev) => (prev[label] === more ? prev : { ...prev, [label]: more }));
  };
  useEffect(() => {
    Object.keys(taskColumnRefs.current).forEach(measureTaskColumn);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tasksQuery.data, rightPanel]);
  const renderTaskCard = (task) => {
    const done = isTaskDone(task);
    const assignee = task.assignee;
    const everyone = assignee === null;
    const mine = assignee?.id === meId;
    // Leader opens any card, a member their own and Everyone's (N-04, WS-19 rule).
    const canView = can(role, 'view', task, meId);
    // The whole card opens the view; the buttons inside stop the click.
    const open = canView ? () => setViewTask(task) : undefined;
    return (
      <div
        key={task.id}
        onClick={open}
        {...(canView && clickable(open, `View ${task.title}`))}
        className={`border border-[var(--border)] rounded-xl p-3 flex flex-col gap-2.5 transition-all ${
          done ? 'bg-[var(--bg-card)]' : 'bg-[var(--bg-input)]'
        } ${
          canView
            ? 'cursor-pointer hover:border-[var(--accent)] hover:shadow-sm hover:-translate-y-px focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]'
            : 'cursor-default'
        }`}
      >
        <p
          title={task.title}
          className={`font-bricolage text-xs font-bold leading-snug truncate ${
            done ? 'text-[var(--text-muted)] line-through' : 'text-[var(--text-primary)]'
          }`}
        >
          {task.title}
        </p>

        <div className="flex items-center justify-between gap-2 pt-1 border-t border-[var(--border)]">
          <div className="flex items-center gap-1.5 min-w-0">
            {everyone ? (
              <span className="w-6 h-6 rounded-full bg-[var(--accent-tint)] text-[var(--accent)] flex items-center justify-center shrink-0">
                <Users2 size={12} />
              </span>
            ) : (
              <Avatar user={assignee} size="xs" onClick={(e, u) => { e.stopPropagation(); handleOpenPopover(u, e.currentTarget); }} />
            )}
            <button
              type="button"
              disabled={everyone}
              onClick={(e) => { e.stopPropagation(); handleOpenPopover(assignee, e.currentTarget); }}
              className="font-bricolage text-[11px] text-[var(--text-muted)] truncate hover:underline cursor-pointer disabled:no-underline disabled:cursor-default"
            >
              {everyone ? 'Everyone' : mine ? 'You' : assignee?.name}
            </button>
          </div>

          {/* Deadline: leader sees all, a member only their own (WS-19) */}
          {task.dueAt && can(role, 'seeDeadline', task, meId) && (
            <span
              title="Deadline"
              className="shrink-0 flex items-center gap-1 font-mono text-[10px] font-semibold text-[var(--text-muted)]"
            >
              <CalendarDays size={11} />
              {formatDueDate(task.dueAt)}
            </span>
          )}
        </div>

        {(can(role, 'finish', task, meId) || can(role, 'reopen', task, meId) || can(role, 'edit', task, meId) || can(role, 'delete', task, meId)) && (
          <div className="flex items-center justify-end gap-1.5">
            {can(role, 'edit', task, meId) && (
              <button
                type="button"
                onClick={(e) => { e.stopPropagation(); openTaskModal(task); }}
                title="Edit task"
                aria-label={`Edit ${task.title}`}
                className="w-8 h-8 flex items-center justify-center rounded-lg text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors cursor-pointer"
              >
                <Pencil size={13} />
              </button>
            )}
            {can(role, 'delete', task, meId) && (
              <button
                type="button"
                onClick={(e) => { e.stopPropagation(); setDeleteTarget(task); }}
                title="Delete task"
                aria-label={`Delete ${task.title}`}
                className="w-8 h-8 flex items-center justify-center rounded-lg text-[var(--text-muted)] hover:text-[var(--danger)] hover:bg-[var(--danger-tint)] transition-colors cursor-pointer"
              >
                <Trash2 size={13} />
              </button>
            )}
            {can(role, 'finish', task, meId) && (
              <button
                type="button"
                onClick={(e) => { e.stopPropagation(); setFinishTarget(task); }}
                className="ml-1 px-3 h-8 rounded-full bg-[var(--success)] text-white text-[10px] font-bold uppercase tracking-wider hover:opacity-90 transition-opacity flex items-center gap-1 cursor-pointer"
              >
                <Check size={11} strokeWidth={3} />
                <span>Finish</span>
              </button>
            )}
            {can(role, 'reopen', task, meId) && (
              <button
                type="button"
                onClick={(e) => { e.stopPropagation(); handleReopenTask(task); }}
                className="ml-1 px-3 h-8 rounded-full bg-[var(--bg-hover)] border border-[var(--border)] text-[var(--text-primary)] text-[10px] font-bold uppercase tracking-wider hover:border-[var(--border-strong)] transition-colors flex items-center gap-1 cursor-pointer"
              >
                <RotateCcw size={11} strokeWidth={3} />
                <span>Reopen</span>
              </button>
            )}
          </div>
        )}
      </div>
    );
  };

  // `fill`: the last column takes whatever height is left in the panel
  // instead of leaving it empty under a capped list (N-41).
  const renderTaskColumn = (label, rows, fill = false) => {
    if (rows.length === 0) return null;
    return (
      <div className={fill ? 'flex-1 min-h-0 flex flex-col' : ''}>
        <div className="flex items-center gap-2 mb-2 px-1 shrink-0">
          <span className="font-bricolage text-[11px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
            {label} ({rows.length})
          </span>
          <div className="flex-1 h-px bg-[var(--bg-hover)]" />
        </div>
        <div className={`relative ${fill ? 'flex-1 min-h-0 flex flex-col' : ''}`}>
          <div
            ref={(el) => { taskColumnRefs.current[label] = el; }}
            onScroll={() => measureTaskColumn(label)}
            className={`space-y-2 overflow-y-auto pr-0.5 ${fill ? 'flex-1 min-h-0' : TASK_COLUMN_MAX}`}
          >
            {rows.map(renderTaskCard)}
          </div>
          {taskOverflow[label] && (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-0 bottom-0 h-8 bg-gradient-to-t from-[var(--bg-card)] to-transparent"
            />
          )}
        </div>
      </div>
    );
  };


  return (
    <div className="h-screen max-h-screen overflow-hidden bg-[var(--bg-input)] text-[var(--text-primary)] font-sans flex flex-col md:flex-row transition-colors duration-200">
      
      {/* ========================================================================= */}
      {/* 1. GLOBAL NAV SIDEBAR — the shared shell, same as every other page */}
      {/* ========================================================================= */}
      <Sidebar
        activeNav="Groups"
        onNavigate={onNavigate}
        currentUser={currentUser}
        onOpenProfile={onOpenProfile}
        onOpenSettings={onOpenSettings}
        onSignOut={onSignOut}
      />


      {/* ========================================================================= */}
      {/* CENTERED CONTENT AREA: 1280px Max-Width Wrapper */}
      {/* ========================================================================= */}
      <div className="flex-1 md:ml-[var(--sidebar-w,16rem)] transition-[margin,background-color,color] duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] min-w-0 flex flex-col min-h-0 overflow-hidden bg-[var(--bg-input)]">
        
        {/* Full-bleed at every width (author's note, run 29): no outer gutter,
            the columns touch the top bar, the sidebar and the screen edges;
            only the gaps between columns remain. */}
        <div className="flex-1 w-full flex flex-col min-h-0 h-full overflow-hidden">
          
          {/* Three columns: [section rail] [chat] [right panel, when open] */}
          <div className="flex-1 flex flex-col lg:flex-row min-h-0 h-full overflow-hidden transition-all duration-300">
            {/* ------------------------------------------------------------- */}
            {/* 0. SECTION RAIL — Chat / Tasks / Files / Members.               */}
            {/*    Picking one swaps the RIGHT panel; "Chat" closes it so the   */}
            {/*    conversation expands to the full width. Desktop only (lg+):  */}
            {/*    below that the burger menu in the header carries the same    */}
            {/*    list, because a tablet has no room for rail + chat + panel.  */}
            {/* ------------------------------------------------------------- */}
            <nav
              aria-label="Workspace sections"
              className="hidden shrink-0 lg:flex lg:flex-col gap-1 lg:w-[168px] lg:overflow-visible lg:bg-[var(--bg-card)] lg:border-r lg:border-[var(--border)] lg:rounded-none lg:p-1.5 lg:h-full lg:self-stretch"
            >
              {SECTIONS.map((s) => {
                const Icon = s.icon;
                const active = s.key === 'chat' ? rightPanel === null : rightPanel === s.key;
                return (
                  <button
                    key={s.key}
                    type="button"
                    onClick={() => openSection(s.key)}
                    aria-current={active ? 'page' : undefined}
                    className={`shrink-0 flex items-center gap-2.5 px-2.5 h-9 rounded-xl text-xs font-bold transition-all cursor-pointer border lg:border-0 ${
                      active
                        ? 'bg-[var(--accent-tint)] text-[var(--accent)] border-[var(--accent)]'
                        : 'bg-[var(--bg-card)] lg:bg-transparent text-[var(--text-muted)] border-[var(--border)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]'
                    }`}
                  >
                    <Icon size={15} className="shrink-0" />
                    <span className="lg:flex-1 lg:text-left truncate">{s.label}</span>
                    {s.count > 0 && (
                      <span
                        className={`shrink-0 min-w-[20px] px-1.5 py-0.5 rounded-full text-[10px] font-mono font-bold ${
                          active
                            ? 'bg-[var(--accent)] text-white'
                            : 'bg-[var(--bg-input)] text-[var(--text-muted)] border border-[var(--border)]'
                        }`}
                      >
                        {s.count}
                      </span>
                    )}
                  </button>
                );
              })}
            </nav>

            {/* ------------------------------------------------------------- */}
            {/* 1. CHAT — grows to fill whatever the right panel leaves.        */}
            {/* ------------------------------------------------------------- */}
            <main
              ref={chatRef}
              className={`flex-1 min-w-0 h-full min-h-0 bg-[var(--bg-card)] rounded-none flex-col overflow-hidden shadow-none ${
                // Below xl the rail plus a panel leave the chat too narrow to
                // read (N-08), so the panel takes the column and the chat hides.
                rightPanel ? 'hidden xl:flex' : 'flex'
              }`}
            >
              
              {/* Header Row — single row at every width. The group cover sits
                  behind it so the workspace has the banner every other page has. */}
              <div className="relative px-3 sm:px-5 py-3 sm:py-3.5 border-b border-[var(--border)] flex items-center justify-between gap-2 shrink-0 bg-[var(--bg-card)]">
                {/* Appears after a moment: the first connection takes one too. */}
                {!connected && (
                  <div
                    role="status"
                    style={{ animationDelay: '1.5s' }}
                    className="absolute left-1/2 top-full z-10 mt-2 -ml-[70px] w-[140px] flex items-center justify-center gap-1.5 py-1 rounded-full bg-[var(--bg-card)] border border-[var(--border)] shadow-[var(--shadow-popover)] font-bricolage text-[11px] font-semibold text-[var(--text-muted)] pointer-events-none animate-in fade-in"
                  >
                    <Loader2 size={12} className="animate-spin" />
                    Reconnecting...
                  </div>
                )}
                <div className="relative flex items-center gap-2.5 sm:gap-3 min-w-0 flex-1">
                  <button
                    onClick={handleLeaveWorkspace}
                    title="Back"
                    aria-label="Back"
                    className="flex shrink-0 w-10 h-10 sm:w-9 sm:h-9 rounded-xl border border-[var(--border)] bg-[var(--bg-card)] hover:bg-[var(--bg-hover)] text-[var(--text-primary)] transition-colors items-center justify-center"
                  >
                    <ArrowLeft size={16} />
                  </button>

                  {/* Group Name + Category Badge */}
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <h1 className="font-bricolage text-base sm:text-lg font-bold text-[var(--text-primary)] tracking-tight truncate">
                        {group.name}
                      </h1>
                      {/* Small Amber Category Badge "CS401" */}
                      {group.course && (
                        <span
                          style={{ backgroundColor: accentOf(group).tint, color: accentOf(group).solid }}
                          className="hidden sm:inline-block text-[11px] font-mono font-bold px-2 py-0.5 rounded-full shrink-0"
                        >
                          {group.course}
                        </span>
                      )}
                    </div>
                    {group.course && (
                      <p className="sm:hidden font-bricolage text-[11px] text-[var(--text-muted)] truncate">
                        {group.course}
                      </p>
                    )}
                  </div>
                </div>

                {/* Right: notifications & group settings actions */}
                <div className="relative flex items-center gap-1.5 sm:gap-2 shrink-0">
                  <div className="flex items-center gap-1.5 sm:gap-2">
                    <div className="hidden md:flex">
                      <NotificationMenu
                        onOpenSettings={onOpenSettings}
                        iconSize={18}
                        buttonClassName={bellButtonClass}
                      />
                    </div>

                    {/* Phone: one menu instead of the rail and the gear. */}
                    {renderNavMenu()}

                    {/* Desktop keeps the gear, and only a leader ever sees it. */}
                    {isLeader && (
                      <button
                        type="button"
                        onClick={handleOpenGroupSettings}
                        className={`hidden lg:flex ${ICON_BTN}`}
                        title="Group settings"
                        aria-label="Group settings"
                      >
                        <Settings size={17} className="text-[var(--text-primary)]" strokeWidth={2} />
                      </button>
                    )}
                  </div>
                </div>
              </div>

              {/* Message Thread (Scrollable ONLY here, newest at bottom) */}
              <div
                onScroll={onThreadScroll}
                className="flex-1 overflow-y-auto [overflow-anchor:none] p-4 sm:p-6 space-y-4 sm:space-y-5 bg-[var(--bg-page)] min-h-0"
              >
                {thread.hasOlder && (
                  <div className="flex justify-center">
                    <button
                      type="button"
                      onClick={handleLoadOlder}
                      disabled={thread.loadingOlder}
                      className="inline-flex items-center gap-2 font-bricolage text-xs font-semibold text-[var(--accent)] px-4 py-2 rounded-full bg-[var(--bg-card)] border border-[var(--border)] hover:bg-[var(--bg-hover)] transition-colors cursor-pointer disabled:cursor-default"
                    >
                      {thread.loadingOlder && <Loader2 size={13} className="animate-spin" />}
                      Load earlier
                    </button>
                  </div>
                )}

                {thread.loading ? (
                  <MessageSkeleton count={5} />
                ) : thread.error ? (
                  <ErrorState error={thread.error} onRetry={thread.retry} title="Messages could not be loaded" variant="compact" />
                ) : messages.length === 0 ? (
                  <div className="flex-1 flex flex-col items-center justify-center py-16 text-center my-auto">
                    <div className="w-12 h-12 rounded-2xl bg-[var(--bg-input)] border border-[var(--border)] flex items-center justify-center mb-3 text-[var(--text-muted)]">
                      <MessageSquare size={22} strokeWidth={1.75} />
                    </div>
                    <h3 className="font-bricolage text-sm font-bold text-[var(--text-primary)]">
                      Welcome to {group.name}
                    </h3>
                    <p className="font-bricolage text-xs text-[var(--text-muted)] mt-1 max-w-sm">
                      This workspace is ready for discussion, document sharing, and collaborative study. Send a message to get started!
                    </p>
                  </div>
                ) : (
                  messages.map((msg, i) => {
                  // The clientId stays when the echo replaces the local copy.
                  const key = msg.clientId || msg.id;
                  const day = formatDay(msg.time);
                  const dayLine = (i === 0 || formatDay(messages[i - 1].time) !== day) && (
                    <div className="flex items-center justify-center my-2">
                      <span className="font-bricolage text-[11px] font-semibold text-[var(--text-muted)] px-3 py-1 rounded-full bg-[var(--bg-input)] border border-[var(--border)]">
                        {day}
                      </span>
                    </div>
                  );
                  // Server-authored line (WS-36): centred, muted, no avatar.
                  if (msg.type === 'system') {
                    return (
                      <Fragment key={key}>
                      {dayLine}
                      <div data-msg-id={msg.id} className="flex justify-center">
                        <span className="font-bricolage text-[11px] text-[var(--text-muted)] px-3 py-1 rounded-full bg-[var(--bg-input)] border border-[var(--border)]">
                          {msg.content} · {formatClockTime(msg.time)}
                        </span>
                      </div>
                      </Fragment>
                    );
                  }

                  // Contract §8.1: the author rides on the message; presence
                  // comes from the member row (§2.2), never a name lookup.
                  const author = msg.author;
                  const isUser = author.id === meId;
                  const presence = memberList.find((m) => m.id === author.id)?.presence;
                  // A soft-deleted author (ADD-03) still renders, but nothing
                  // about them opens a profile.
                  const openAuthor = author.deleted ? undefined : (e) => handleOpenPopover(author, e.currentTarget);
                  const quoted = msg.replyTo ? messages.find((m) => m.id === msg.replyTo.id) : null;
                  // Someone called me out — a mention (by id or @everyone) or a
                  // reply to my message: the bubble gets the amber tint (N-19).
                  const callsMe = !isUser && (mentionsUser(msg.mentions, meId) || quoted?.author?.id === meId);
                  return (
                    <Fragment key={key}>
                    {dayLine}
                    <div
                      data-msg-id={msg.id}
                      onPointerDown={startLongPress(msg)}
                      onPointerMove={moveGesture}
                      onPointerUp={endGesture(msg)}
                      onPointerLeave={cancelLongPress}
                      onPointerCancel={cancelLongPress}
                      style={{ touchAction: 'pan-y' }}
                      onContextMenu={(e) => { if (window.matchMedia('(hover: none)').matches) e.preventDefault(); }}
                      className={`group/msg relative flex gap-3 max-w-2xl select-none sm:select-text rounded-2xl transition-[opacity,box-shadow] ${
                        isUser ? 'ml-auto flex-row-reverse' : 'mr-auto'
                      } ${msg.pending && !msg.attachment ? 'opacity-50' : ''} ${highlightId === msg.id ? 'ring-2 ring-[var(--accent)] ring-offset-4 ring-offset-[var(--bg-page)]' : ''}`}
                    >
                      {/* Avatar */}
                      <div className="shrink-0 mt-0.5">
                        <Avatar
                          user={{ ...author, presence }}
                          size="sm"
                          showPresence={!author.deleted}
                          ringSurface="border-[var(--bg-page)]"
                          onClick={openAuthor}
                        />
                      </div>

                      {/* Content Column */}
                      <div className={`space-y-1 min-w-0 ${isUser ? 'text-right' : 'text-left'}`}>
                        {/* Header: Name + Timestamp */}
                        <div className={`flex items-center gap-2 ${isUser ? 'justify-end' : 'justify-start'}`}>
                          {/* Same target as the avatar (WS-09) */}
                          <button
                            type="button"
                            disabled={author.deleted}
                            onClick={openAuthor}
                            className="font-bricolage text-xs font-bold text-[var(--text-primary)] hover:underline cursor-pointer truncate disabled:text-[var(--text-muted)] disabled:italic disabled:no-underline disabled:cursor-default"
                          >
                            {isUser ? 'You' : author.name}
                          </button>
                          <span className="font-bricolage text-[11px] text-[var(--text-muted)]">
                            {formatClockTime(msg.time)}
                          </span>
                        </div>

                        {/* Body. Text gets a bubble; an image or a file stands
                            bare (WS-38): a rounded thumbnail or a compact chip. */}
                        {msg.type === 'text' && (
                          <div
                            className={`rounded-2xl p-3.5 text-[13px] font-sans leading-relaxed text-left inline-block max-w-full ${
                              isUser
                                ? 'bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)] rounded-tr-xs'
                                : callsMe
                                  ? 'bg-[rgb(var(--warning-rgb)/0.14)] text-[var(--text-primary)] border border-[rgb(var(--warning-rgb)/0.45)] rounded-tl-xs'
                                  : 'bg-[var(--bg-input)] text-[var(--text-primary)] border border-[var(--border)] rounded-tl-xs'
                            }`}
                          >
                            {/* Quote of the message this replies to (WS-11) */}
                            {msg.replyTo && (
                              <button
                                type="button"
                                disabled={!quoted}
                                onClick={() => jumpToMessage(msg.replyTo.id)}
                                title="Go to the message"
                                className={`block w-full text-left mb-2 pl-2.5 border-l-2 text-[11px] leading-snug cursor-pointer hover:opacity-100 disabled:cursor-default ${
                                  isUser ? 'border-[rgb(var(--btn-primary-text-rgb)/0.5)] opacity-80' : 'border-[var(--accent)] opacity-90'
                                }`}
                              >
                                <p className="font-bricolage font-bold truncate">
                                  {quoted ? (quoted.author?.id === meId ? 'You' : quoted.author?.name) : 'Message'}
                                </p>
                                <p className="line-clamp-2 break-words">
                                  {quoted ? (quoted.type === 'text' ? quoted.content : quoted.type === 'image' ? 'Photo' : quoted.file?.name) : 'Message unavailable'}
                                </p>
                              </button>
                            )}
                            <MentionText
                              content={msg.content}
                              mentions={msg.mentions}
                              people={peopleById}
                              isUser={isUser}
                              onOpen={handleOpenPopover}
                            />
                          </div>
                        )}

                        {/* Upload in flight (N-20): name, progress bar, X to cancel until the
                            file is on the server; the echo replaces the card. */}
                        {msg.pending && msg.attachment && (msg.type === 'file' || msg.type === 'image') && (
                          <div
                            role="status"
                            aria-label={`Uploading ${msg.attachment.file.name}`}
                            className="p-3 rounded-xl bg-[var(--bg-card)] border border-[var(--border)] flex items-center gap-3 w-[280px] max-w-full text-left"
                          >
                            <div className="w-9 h-9 rounded-lg bg-[var(--accent-tint)] text-[var(--accent)] flex items-center justify-center shrink-0">
                              {msg.type === 'image' ? <ImageIcon size={17} /> : <FileText size={17} />}
                            </div>
                            <div className="min-w-0 flex-1">
                              <p className="font-bricolage text-xs font-bold text-[var(--text-primary)] truncate">{msg.attachment.file.name}</p>
                              <div className="mt-1.5 h-1.5 rounded-full bg-[var(--bg-input)] overflow-hidden">
                                <div
                                  className="h-full rounded-full bg-[var(--accent)] transition-[width] duration-200"
                                  style={{ width: `${msg.fileId ? 100 : Math.max(4, msg.progress || 0)}%` }}
                                />
                              </div>
                            </div>
                            {!msg.fileId && (
                              <button
                                type="button"
                                onClick={() => thread.cancel(msg)}
                                title="Cancel upload"
                                aria-label={`Cancel uploading ${msg.attachment.file.name}`}
                                className="shrink-0 w-8 h-8 rounded-lg text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] flex items-center justify-center cursor-pointer"
                              >
                                <X size={16} />
                              </button>
                            )}
                          </div>
                        )}

                        {msg.type === 'file' && msg.file && !(msg.pending && msg.attachment) && (
                          <div className="p-2.5 rounded-xl bg-[var(--bg-card)] border border-[var(--border)] inline-flex items-center gap-3 max-w-full text-left">
                            <div className="w-8 h-8 rounded-lg bg-[var(--accent-tint)] text-[var(--accent)] flex items-center justify-center shrink-0">
                              <FileText size={16} />
                            </div>
                            <div className="min-w-0">
                              <p className="font-bricolage text-xs font-bold text-[var(--text-primary)] truncate">
                                {msg.file.name}
                              </p>
                              <p className="font-mono text-[10px] text-[var(--text-muted)]">
                                {formatBytes(msg.file.sizeBytes)}
                              </p>
                            </div>
                            <a
                              href={msg.file.url}
                              download={msg.file.name}
                              title="Download"
                              aria-label={`Download ${msg.file.name}`}
                              className="shrink-0 w-8 h-8 rounded-lg text-[var(--accent)] hover:bg-[var(--accent-tint)] flex items-center justify-center cursor-pointer"
                            >
                              <Download size={15} />
                            </a>
                          </div>
                        )}

                        {msg.type === 'image' && msg.image && !(msg.pending && msg.attachment) && (
                          <button
                            type="button"
                            onClick={() => setLightboxImage(msg.image)}
                            title={msg.image.title}
                            style={msg.image.width ? { width: Math.min(260, msg.image.width) } : undefined}
                            className="block rounded-2xl overflow-hidden border border-[var(--border)] hover:border-[var(--accent)] transition-colors max-w-[260px] cursor-pointer"
                          >
                            <img
                              src={msg.image.url}
                              alt={msg.image.title || 'Shared image'}
                              // Its place is kept before it loads, so the thread does not jump.
                              width={msg.image.width}
                              height={msg.image.height}
                              className="block w-full h-auto max-h-64 object-cover"
                            />
                          </button>
                        )}

                        {/* Optimistic send that rejected (GEN-16): keep the words, offer a resend. */}
                        {msg.failed && (
                          <div role="alert" className="flex flex-wrap items-center gap-x-1.5 justify-end text-[11px] font-semibold text-[var(--danger)]">
                            <WifiOff size={12} className="shrink-0" />
                            <span>{msg.error ? `Not sent: ${msg.error}` : 'Not sent'}</span>
                            <span aria-hidden="true">·</span>
                            <button
                              type="button"
                              onClick={() => handleRetrySend(msg)}
                              className="underline underline-offset-2 hover:opacity-80 cursor-pointer"
                            >
                              Retry
                            </button>
                          </div>
                        )}
                      </div>

                      {/* Desktop hover action (WS-11). Phone uses the long-press sheet. */}
                      {canReplyTo(msg) && (
                      <button
                          type="button"
                          onClick={() => beginReply(msg)}
                          title="Reply"
                          aria-label={`Reply to ${author.name}`}
                          className="hidden sm:flex self-center shrink-0 w-8 h-8 items-center justify-center rounded-lg text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] opacity-0 group-hover/msg:opacity-100 focus-visible:opacity-100 transition-opacity cursor-pointer"
                        >
                          <Reply size={15} />
                        </button>
                      )}
                    </div>
                    </Fragment>
                  );
                })
              )}

                <div ref={chatBottomRef} />
              </div>

              {/* ------------------------------------------------------------- */}
              {/* COMPOSER BAR (PINNED AT BOTTOM, NEVER SCROLLS WITH MESSAGES!) */}
              {/* ------------------------------------------------------------- */}
              <div className="p-3 sm:p-4 border-t border-[var(--border)] bg-[var(--bg-card)] relative shrink-0">
                
                {/* Replying to … (WS-11) */}
                {replyTo && (
                  <div className="mb-2 pl-3 pr-1 py-1.5 rounded-xl bg-[var(--bg-input)] border-l-2 border-[var(--accent)] flex items-center gap-2 animate-in fade-in slide-in-from-bottom-1 duration-150">
                    <Reply size={13} className="text-[var(--accent)] shrink-0" />
                    <div className="min-w-0 flex-1 text-[11px] leading-snug">
                      <p className="font-bricolage font-bold text-[var(--text-primary)] truncate">
                        Replying to {replyTo.author?.id === meId ? 'yourself' : replyTo.author?.name}
                      </p>
                      <p className="text-[var(--text-muted)] truncate">
                        {replyTo.type === 'text' ? replyTo.content : replyTo.type === 'image' ? 'Photo' : replyTo.file?.name}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setReplyTo(null)}
                      aria-label="Cancel reply"
                      className="shrink-0 w-8 h-8 rounded-lg flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
                    >
                      <X size={14} />
                    </button>
                  </div>
                )}

                {/* Queued attachments (WS-38): thumbnails and chips, each removable */}
                {pendingAttachments.length > 0 && (
                  <div className="mb-2 flex gap-2 overflow-x-auto pb-1 [scrollbar-width:thin]">
                    {pendingAttachments.map((a) => (
                      <div key={a.key} className="relative shrink-0 animate-in fade-in zoom-in-95 duration-150">
                        {a.reading ? (
                          <div
                            role="status"
                            aria-label={`Loading ${a.file.name}`}
                            className="w-16 h-16 rounded-xl border border-[var(--border)] bg-[var(--bg-input)] animate-pulse flex items-center justify-center text-[var(--text-muted)]"
                          >
                            <Loader2 size={16} className="animate-spin" />
                          </div>
                        ) : a.kind === 'image' ? (
                          <img
                            src={a.url}
                            alt={a.file.name}
                            className="w-16 h-16 rounded-xl object-cover border border-[var(--border)]"
                          />
                        ) : (
                          <div className="h-16 max-w-[180px] px-3 rounded-xl border border-[var(--border)] bg-[var(--bg-input)] flex items-center gap-2">
                            <FileText size={16} className="text-[var(--accent)] shrink-0" />
                            <div className="min-w-0">
                              <p className="font-bricolage text-[11px] font-bold text-[var(--text-primary)] truncate">{a.file.name}</p>
                              <p className="font-mono text-[10px] text-[var(--text-muted)]">{formatBytes(a.file.size)}</p>
                            </div>
                          </div>
                        )}
                        <button
                          type="button"
                          onClick={() => removePending(a.key)}
                          aria-label={`Remove ${a.file.name}`}
                          className="absolute -top-1.5 -right-1.5 w-5 h-5 rounded-full bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)] flex items-center justify-center shadow cursor-pointer"
                        >
                          <X size={11} strokeWidth={3} />
                        </button>
                      </div>
                    ))}
                  </div>
                )}

                <form onSubmit={handleSendMessage} className="flex items-end gap-2">
                  {/* Action Icon Buttons: Attach File, Add Image */}
                  <div className="flex items-center gap-1 shrink-0 pb-1">
                    <button
                      type="button"
                      onClick={() => chatFileInputRef.current?.click()}
                      title="Attach a file"
                      className="p-2 rounded-full hover:bg-[var(--bg-hover)] text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-colors"
                    >
                      <Paperclip size={18} />
                    </button>
                    <button
                      type="button"
                      onClick={() => chatImageInputRef.current?.click()}
                      title={`Attach an image · ${IMAGE_HINT}`}
                      className="p-2 rounded-full hover:bg-[var(--bg-hover)] text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-colors"
                    >
                      <ImageIcon size={18} />
                    </button>
                    <input
                      ref={chatFileInputRef}
                      name="attachment"
                      type="file"
                      accept={FILE_ACCEPT}
                      multiple
                      className="hidden"
                      onChange={handlePickChatFiles}
                    />
                    <input
                      ref={chatImageInputRef}
                      name="image"
                      type="file"
                      accept={IMAGE_ACCEPT}
                      multiple
                      className="hidden"
                      onChange={handlePickChatImages}
                    />
                  </div>

                  {/* Rounded Input Field. A textarea so Shift+Enter can break a
                      line (WS-06); one row tall until the text needs more. */}
                  <div className="flex-1 relative">
                    {mention && (
                      <MentionPicker
                        members={mentionMatches}
                        active={mentionIndex}
                        onPick={pickMention}
                        onClose={() => setMention(null)}
                      />
                    )}
                    <textarea
                      ref={chatInputRef}
                      name="message"
                      rows={1}
                      value={inputText}
                      maxLength={LIMITS.MESSAGE_MAX}
                      onChange={(e) => {
                        setInputText(e.target.value);
                        autoGrow(e.target);
                        updateMention(e.target);
                      }}
                      onClick={(e) => updateMention(e.target)}
                      onBlur={() => setTimeout(() => setMention(null), 150)}
                      onKeyDown={onComposerKeyDown}
                      placeholder={pendingAttachments.length > 0 ? 'Add a caption (optional)' : 'Write a message'}
                      aria-label="Message"
                      className={`block w-full pl-4 py-3 rounded-[22px] bg-[var(--bg-input)] border border-[var(--border)] focus:border-[var(--accent)] focus:ring-1 focus:ring-[var(--accent)] font-bricolage text-[13px] tracking-[0.01em] leading-[18px] text-[var(--text-primary)] placeholder-[var(--text-muted)] outline-none transition-colors resize-none overflow-y-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden ${
                        inputText.length >= MESSAGE_COUNT_FROM ? 'pr-28' : 'pr-4'
                      }`}
                    />
                    <CharCount
                      value={inputText}
                      max={LIMITS.MESSAGE_MAX}
                      showFrom={MESSAGE_COUNT_FROM}
                      className="absolute right-4 bottom-3 pointer-events-none"
                    />
                  </div>

                  {/* Black Circular Send Button */}
                  <button
                    type="submit"
                    disabled={!canSend}
                    title="Send message"
                    className="w-10 h-10 mb-0.5 rounded-full bg-[var(--btn-primary-bg)] hover:opacity-90 disabled:opacity-30 disabled:cursor-not-allowed text-[var(--btn-primary-text)] flex items-center justify-center shrink-0 transition-all  active:scale-95"
                  >
                    <Send size={16} />
                  </button>
                </form>
              </div>

            </main>

            {/* ------------------------------------------------------------- */}
            {/* 2. RIGHT PANEL — exactly one of tasks / files / members */}
            {/* ------------------------------------------------------------- */}
            {rightPanel && (
              <aside
                ref={panelRef}
                id="workspace-right-panel"
                aria-label={activeSectionLabel}
                // xl: the slot stays 288 px wide (the chat never moves); a wider
                // panel pulls its left edge over the chat with a negative margin.
                style={{
                  '--panel-w': `${panelWidth}px`,
                  '--panel-ml': `${PANEL_MIN - panelWidth}px`,
                  transition: panelDragging ? 'none' : undefined
                }}
                className={`flex-1 xl:flex-none xl:relative xl:z-10 xl:w-[var(--panel-w)] xl:ml-[var(--panel-ml)] min-w-0 h-full min-h-0 bg-[var(--bg-card)] xl:border-l border-[var(--border)] rounded-none flex flex-col overflow-hidden transition-all duration-300 animate-in fade-in slide-in-from-right-4 ${
                  panelWidth > PANEL_MIN ? 'xl:shadow-popover' : ''
                }`}
              >
                {/* xl only: drag or arrow keys widen the panel; double-click resets. */}
                <div
                  role="separator"
                  aria-orientation="vertical"
                  aria-label="Resize the panel"
                  aria-valuemin={PANEL_MIN}
                  aria-valuenow={panelWidth}
                  tabIndex={0}
                  title="Drag to resize. Double-click to reset."
                  onPointerDown={startPanelDrag}
                  onDoubleClick={() => setPanelWidth(PANEL_MIN)}
                  onKeyDown={onPanelHandleKey}
                  className={`hidden xl:block absolute inset-y-0 left-0 z-20 w-1.5 cursor-col-resize touch-none transition-colors hover:bg-accent/40 focus-visible:outline-none focus-visible:bg-accent/40 ${
                    panelDragging ? 'bg-accent/40' : ''
                  }`}
                />
                {/* Below xl, opening a panel hides the chat and its header (N-08);
                    below lg the rail is hidden too, so the panel carries its own
                    exit, bell and menu. */}
                <div className="xl:hidden shrink-0 flex items-center justify-between gap-2 px-3 py-2 border-b border-[var(--border)] bg-[var(--bg-card)]">
                  <button
                    type="button"
                    onClick={() => openSection('chat')}
                    className="inline-flex items-center gap-2 px-2 py-2 min-h-[44px] rounded-xl text-xs font-bold text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
                  >
                    <ArrowLeft size={16} />
                    <span>Chat</span>
                  </button>
                  <div className="flex items-center gap-1.5">
                    {/* Tablet only. The chat header carries the bell on the chat
                        tab, but a panel replaces that header, so every other tab
                        would lose it: the desktop sidebar has no bell, and the
                        phone top bar (which does) is not mounted at this width. */}
                    <div className="hidden md:flex xl:hidden">
                      <NotificationMenu
                        onOpenSettings={onOpenSettings}
                        iconSize={18}
                        buttonClassName={bellButtonClass}
                      />
                    </div>
                    {renderNavMenu()}
                  </div>
                </div>
                {rightPanel === 'tasks' && (
                  <>
                    {/* Task Panel Header */}
                    <div className="p-3.5 sm:p-4 border-b border-[var(--border)] flex items-center justify-between shrink-0">
                      <div className="flex items-center gap-2">
                        <h2 className="font-bricolage text-[13px] font-bold uppercase tracking-[0.01em] text-[var(--text-primary)]">
                          Tasks
                        </h2>
                        <span className="text-[11px] font-mono px-2 py-0.5 rounded-full bg-[var(--bg-input)] text-[var(--text-muted)] border border-[var(--border)] font-semibold">
                          {tasks.length}
                        </span>
                      </div>

                      <div className="flex items-center gap-1.5">
                        {/* Leader-only "+ Add task" button */}
                        {can(role, 'add', null, meId) && (
                          <button
                            onClick={() => openTaskModal()}
                            className="px-2.5 py-1 rounded-full bg-[var(--btn-primary-bg)] hover:opacity-90 text-[var(--btn-primary-text)] text-[11px] font-bold uppercase tracking-wider transition-all flex items-center gap-1"
                            title="Add new task (Group leader only)"
                          >
                            <Plus size={12} strokeWidth={2.5} />
                            <span>Add task</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={closeRightPanel}
                          title="Close"
                          className="p-1.5 rounded-lg text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors"
                        >
                          <X size={16} />
                        </button>
                      </div>
                    </div>

                    {/* Two columns, each its own scroller (WS-12, WS-21) */}
                    <div className="flex-1 overflow-y-auto p-3 flex flex-col gap-4 text-xs font-sans min-h-0">
                      {tasksQuery.loading && !tasksQuery.data && <ListRowSkeleton count={4} />}
                      {tasksQuery.error && (
                        <ErrorState error={tasksQuery.error} onRetry={tasksQuery.retry} title="Tasks could not be loaded" variant="compact" />
                      )}
                      {!tasksQuery.loading && !tasksQuery.error && tasks.length === 0 && (
                        <div className="py-12 px-4 text-center">
                          <CheckCircle2 size={32} className="mx-auto text-[var(--text-muted)] mb-2 stroke-[1.5]" />
                          <p className="font-bricolage text-sm font-bold text-[var(--text-primary)]">
                            No tasks yet
                          </p>
                          <p className="font-bricolage text-[13px] text-[var(--text-muted)] mt-1 mb-4">
                            Keep the group aligned by assigning items.
                          </p>
                          {can(role, 'add', null, meId) && (
                            <button
                              onClick={() => openTaskModal()}
                              className="px-4 py-2 rounded-full bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)] text-xs font-bold uppercase tracking-wider"
                            >
                              + Add first task
                            </button>
                          )}
                        </div>
                      )}

                      {renderTaskColumn('In progress', inProgressTasks)}
                      {inProgressTasks.length > 0 && doneTasks.length > 0 && (
                        <div className="-mx-3 h-px bg-[var(--border)] shrink-0" role="separator" />
                      )}
                      {renderTaskColumn('Done', doneTasks, true)}
                    </div>
                  </>
                )}

                {rightPanel === 'files' && (
                  <>
                    <div className="p-3.5 sm:p-4 border-b border-[var(--border)] flex items-center justify-between gap-2 shrink-0">
                      <div className="flex items-center gap-2 min-w-0">
                        <h2 className="font-bricolage text-[13px] font-bold uppercase tracking-[0.01em] text-[var(--text-primary)]">
                          Files
                        </h2>
                        <span className="text-[11px] font-mono px-2 py-0.5 rounded-full bg-[var(--bg-input)] text-[var(--text-muted)] border border-[var(--border)] font-semibold">
                          <FilesCounter count={files.length} max={LIMITS.FILES_PER_GROUP_MAX} />
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        {isLeader && (
                          <>
                            <input
                              ref={fileInputRef}
                              name="files"
                              type="file"
                              accept={FILE_ACCEPT}
                              multiple
                              className="hidden"
                              onChange={handleUploadFiles}
                            />
                            <button
                              type="button"
                              onClick={() => fileInputRef.current?.click()}
                              disabled={uploadingFiles.length > 0 || files.length >= LIMITS.FILES_PER_GROUP_MAX}
                              title={
                                files.length >= LIMITS.FILES_PER_GROUP_MAX
                                  ? 'The panel is full. Remove a file to add another one.'
                                  : 'Add a file'
                              }
                              className="px-2.5 py-1 rounded-full bg-[var(--btn-primary-bg)] hover:opacity-90 disabled:opacity-40 disabled:cursor-not-allowed text-[var(--btn-primary-text)] text-[11px] font-bold uppercase tracking-wider transition-all flex items-center gap-1"
                            >
                              <Plus size={12} strokeWidth={2.5} />
                              <span>Add</span>
                            </button>
                          </>
                        )}
                        <button
                          type="button"
                          onClick={closeRightPanel}
                          title="Close"
                          className="p-1.5 rounded-lg text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors"
                        >
                          <X size={16} />
                        </button>
                      </div>
                    </div>

                    <p className="px-3.5 py-2 text-[11px] text-[var(--text-muted)] border-b border-[var(--border)] shrink-0">
                      {isLeader
                        ? 'Course material for this group. Only you can add or remove it.'
                        : 'Course material for this group. Only the group leader can change it.'}
                    </p>

                    <div className="flex-1 overflow-y-auto p-3 space-y-2 min-h-0">
                      {filesQuery.loading && !filesQuery.data ? (
                        <ListRowSkeleton count={3} />
                      ) : filesQuery.error ? (
                        <ErrorState error={filesQuery.error} onRetry={filesQuery.retry} title="Files could not be loaded" variant="compact" />
                      ) : files.length === 0 && uploadingFiles.length === 0 ? (
                        <div className="py-12 text-center">
                          <FolderOpen size={28} className="mx-auto text-[var(--text-muted)] mb-2 opacity-40" />
                          <p className="font-bricolage text-[13px] font-bold text-[var(--text-primary)]">No files yet</p>
                          <p className="text-[11px] text-[var(--text-muted)] mt-1 px-4">
                            {isLeader
                              ? 'Add course material for the group to study from.'
                              : 'The group leader has not added any material yet.'}
                          </p>
                        </div>
                      ) : (
                        <>
                        {uploadingFiles.map((f) => (
                          <div
                            key={f.key}
                            role="status"
                            aria-label={`Uploading ${f.name}`}
                            className="p-2.5 rounded-xl border border-dashed border-[var(--border)] bg-[rgb(var(--bg-input-rgb)/0.6)] flex items-center gap-2.5"
                          >
                            <div className="w-9 h-9 rounded-lg bg-[var(--accent-tint)] text-[var(--accent)] flex items-center justify-center shrink-0">
                              <Loader2 size={16} className="animate-spin" />
                            </div>
                            <div className="min-w-0 flex-1">
                              <p className="font-bricolage text-xs font-bold text-[var(--text-primary)] truncate">{f.name}</p>
                              <p className="font-mono text-[10px] text-[var(--text-muted)] truncate">
                                {formatBytes(f.sizeBytes)} · {f.progress}%
                              </p>
                              <div className="mt-1 h-1.5 rounded-full bg-[var(--bg-card)] overflow-hidden">
                                <div
                                  className="h-full rounded-full bg-[var(--accent)] transition-[width] duration-200"
                                  style={{ width: `${Math.max(4, f.progress)}%` }}
                                />
                              </div>
                            </div>
                            <button
                              type="button"
                              onClick={() => f.controller.abort()}
                              title="Cancel upload"
                              aria-label={`Cancel uploading ${f.name}`}
                              className="shrink-0 w-8 h-8 flex items-center justify-center rounded-lg text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors cursor-pointer"
                            >
                              <X size={15} />
                            </button>
                          </div>
                        ))}
                        {sortByName(files).map((f) => (
                          <div
                            key={f.id}
                            className="p-2.5 rounded-xl border border-[var(--border)] bg-[var(--bg-input)] flex items-center gap-2.5"
                          >
                            {/* Images open in the lightbox; anything else opens in a new tab (the browser previews PDFs). */}
                            {f.contentType?.startsWith('image/') ? (
                              <button
                                type="button"
                                onClick={() => setLightboxImage({ url: f.url, title: f.name })}
                                className="w-9 h-9 rounded-lg overflow-hidden bg-[var(--accent-tint)] shrink-0 cursor-pointer"
                                aria-label={`Preview ${f.name}`}
                              >
                                <img src={f.url} alt="" className="w-full h-full object-cover" />
                              </button>
                            ) : (
                              <a
                                href={f.url}
                                target="_blank"
                                rel="noopener"
                                className="w-9 h-9 rounded-lg bg-[var(--accent-tint)] text-[var(--accent)] flex items-center justify-center shrink-0"
                                aria-label={`Open ${f.name}`}
                              >
                                <FileText size={16} />
                              </a>
                            )}
                            <div className="min-w-0 flex-1">
                              <a
                                href={f.url}
                                target="_blank"
                                rel="noopener"
                                className="block font-bricolage text-xs font-bold text-[var(--text-primary)] truncate hover:text-[var(--accent)]"
                              >
                                {f.name}
                              </a>
                              <p className="font-mono text-[10px] text-[var(--text-muted)] truncate">
                                {formatBytes(f.sizeBytes)} · {f.uploadedBy?.id === meId ? 'You' : f.uploadedBy?.name}
                              </p>
                            </div>
                            <a
                              href={f.url}
                              download={f.name}
                              title={`Download ${f.name}`}
                              aria-label={`Download ${f.name}`}
                              className="shrink-0 w-8 h-8 flex items-center justify-center rounded-lg text-[var(--text-muted)] hover:text-[var(--accent)] hover:bg-[var(--accent-tint)] transition-colors"
                            >
                              <Download size={15} />
                            </a>
                            {isLeader && f.source === 'PANEL' && (
                              <button
                                type="button"
                                onClick={() => setRemoveFileTarget(f)}
                                title={`Remove ${f.name}`}
                                aria-label={`Remove ${f.name}`}
                                className="shrink-0 w-8 h-8 flex items-center justify-center rounded-lg text-[var(--text-muted)] hover:text-[var(--danger)] hover:bg-[var(--danger-tint)] transition-colors"
                              >
                                <X size={15} />
                              </button>
                            )}
                          </div>
                        ))}
                        </>
                      )}
                    </div>
                  </>
                )}

                {rightPanel === 'members' && (
                  <>
                    <div className="p-3.5 sm:p-4 border-b border-[var(--border)] flex items-center justify-between shrink-0">
                      <div className="flex items-center gap-2">
                        <h2 className="font-bricolage text-[13px] font-bold uppercase tracking-[0.01em] text-[var(--text-primary)]">
                          Members
                        </h2>
                        <span className="text-[11px] font-mono px-2 py-0.5 rounded-full bg-[var(--bg-input)] text-[var(--text-muted)] border border-[var(--border)] font-semibold">
                          {memberList.length}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={closeRightPanel}
                        title="Close"
                        className="p-1.5 rounded-lg text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors"
                      >
                        <X size={16} />
                      </button>
                    </div>

                    <div className="flex-1 overflow-y-auto p-3 space-y-1 min-h-0">
                      {membersQuery.loading && !membersQuery.data && <ListRowSkeleton count={4} />}
                      {membersQuery.error && (
                        <ErrorState error={membersQuery.error} onRetry={membersQuery.retry} title="Members could not be loaded" variant="compact" />
                      )}
                      {renderMemberGroup('Leader', sortedMembers.leaders)}
                      {sortedMembers.leaders.length > 0 && sortedMembers.members.length > 0 && (
                        /* Bled to the panel edges so it reads as a section break
                           rather than a dash floating between two rows. */
                        <div className="-mx-3 my-2.5 h-px bg-[var(--border)]" role="separator" />
                      )}
                      {renderMemberGroup('Member', sortedMembers.members)}
                    </div>

                    {/* Every role can leave from the list (WS-35, GSET-11). */}
                    <div className="p-3 border-t border-[var(--border)] shrink-0">
                      <button
                        type="button"
                        onClick={() => setLeaveOpen(true)}
                        className="w-full h-10 rounded-xl bg-danger-tint hover:bg-danger/20 text-[var(--danger)] text-xs font-bold transition-colors cursor-pointer flex items-center justify-center gap-2"
                      >
                        <LogOut size={14} />
                        <span>Leave group</span>
                      </button>
                    </div>
                  </>
                )}

              </aside>
            )}

          </div>
        </div>
      </div>

      <ConfirmDialog
        isOpen={Boolean(removeFileTarget)}
        onClose={() => setRemoveFileTarget(null)}
        title="Remove this file?"
        body={`${removeFileTarget?.name || 'This file'} will be removed for everyone in the group.`}
        confirmLabel="Remove"
        cancelLabel="Cancel"
        destructive
        onConfirm={handleRemoveFile}
      />

      {/* ========================================================================= */}
      {/* MODAL: ADD / EDIT TASK (LEADER ONLY, WS-16) */}
      {/* ========================================================================= */}
      <Modal
        isOpen={Boolean(taskModal)}
        onClose={() => setTaskModal(null)}
        title={taskModal?.task ? 'Edit task' : 'Add task'}
      >
        <form onSubmit={handleSaveTask} className="space-y-4">
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label htmlFor="task-title" className="block font-bricolage text-[13px] font-medium text-[var(--text-primary)]">
                Task title
              </label>
              <CharCount value={taskForm.title} max={LIMITS.TASK_NAME_MAX} />
            </div>
            <input
              id="task-title"
              type="text"
              required
              autoFocus
              maxLength={LIMITS.TASK_NAME_MAX}
              placeholder="Task title"
              value={taskForm.title}
              onChange={(e) => editTaskForm('title', { title: e.target.value })}
              className="w-full px-4 py-3 rounded-xl bg-[var(--bg-input)] border border-[var(--border)] focus:border-[var(--accent)] focus:ring-1 focus:ring-[var(--accent)] font-bricolage text-[13px] text-[var(--text-primary)] placeholder-[var(--text-muted)] outline-none"
            />
            {taskFormError?.field === 'title' && (
              <p role="alert" className="mt-1.5 text-xs font-semibold text-[var(--danger)]">
                {taskFormError.message}
              </p>
            )}
          </div>

          <div>
            <span className="block font-bricolage text-[13px] font-medium text-[var(--text-primary)] mb-1.5">
              Assign to
            </span>
            <Select
              value={taskForm.assigneeId}
              onChange={(assigneeId) => editTaskForm('assigneeId', { assigneeId })}
              options={assigneeOptions}
              ariaLabel="Assign to"
              align="left"
              className="[&>button]:px-4 [&>button]:py-3 [&>button]:bg-[var(--bg-input)] [&>button]:font-bricolage [&>button]:text-[13px] [&>button]:font-normal"
            />
            {taskFormError?.field === 'assigneeId' && (
              <p role="alert" className="mt-1.5 text-xs font-semibold text-[var(--danger)]">
                {taskFormError.message}
              </p>
            )}
          </div>

          <div>
            <label htmlFor="task-deadline" className="block font-bricolage text-[13px] font-medium text-[var(--text-primary)] mb-1.5">
              Deadline <span className="text-[var(--danger)]">*</span>
            </label>
            <div className="flex flex-wrap items-center gap-2">
              <DateField
                id="task-deadline"
                value={taskForm.date}
                min={dayKey(new Date())}
                onChange={(date) => editTaskForm('dueAt', { date })}
                ariaLabel="Deadline date"
                placeholder="Pick a date"
                className="flex-1 min-w-[180px] [&>button]:px-4 [&>button]:py-3 [&>button]:bg-[var(--bg-input)] [&>button]:font-bricolage [&>button]:text-[13px] [&>button]:font-normal"
              />
              {taskForm.date && (
                <TimeField
                  value={taskForm.time}
                  onChange={(time) => editTaskForm('dueAt', { time })}
                  ariaLabel="Deadline time"
                />
              )}
              {taskForm.date && (
                <button
                  type="button"
                  onClick={() => editTaskForm('dueAt', { date: '', time: DEFAULT_DEADLINE_TIME })}
                  className="text-[11px] font-semibold text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:underline cursor-pointer"
                >
                  Clear
                </button>
              )}
            </div>
            {(deadlineError || taskFormError?.field === 'dueAt') && (
              <p role="alert" className="mt-1.5 text-xs font-semibold text-[var(--danger)]">
                {deadlineError || taskFormError.message}
              </p>
            )}
          </div>

          {taskFormError && !['title', 'assigneeId', 'dueAt'].includes(taskFormError.field) && (
            <p role="alert" className="text-xs font-semibold text-[var(--danger)]">
              {taskFormError.message}
            </p>
          )}

          <div className="pt-2 flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={() => setTaskModal(null)}
              className="px-4 py-2.5 rounded-full border border-[var(--border)] text-xs font-bold text-[var(--text-primary)] uppercase tracking-wider"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={taskSaving || !taskForm.title.trim() || !deadlineDate || Boolean(deadlineError)}
              className="px-5 py-2.5 rounded-full bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)] text-xs font-bold uppercase tracking-wider disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {taskSaving ? 'Saving…' : taskModal?.task ? 'Save changes' : 'Create task'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Read-only task view (N-04): full title, who, deadline, status; the
          same Edit / Finish the viewer already has on the card. */}
      <Modal isOpen={Boolean(viewTask)} onClose={() => setViewTask(null)} title="Task">
        {viewTask && (
          <div className="space-y-4">
            <p className={`font-bricolage text-base font-bold leading-snug break-words ${isTaskDone(viewTask) ? 'text-[var(--text-muted)] line-through' : 'text-[var(--text-primary)]'}`}>
              {viewTask.title}
            </p>
            <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-xs">
              <dt className="text-[var(--text-muted)] font-medium">Assigned to</dt>
              <dd className="text-[var(--text-primary)] font-semibold">
                {viewTask.assignee === null ? 'Everyone' : viewTask.assignee?.id === meId ? 'You' : viewTask.assignee?.name}
              </dd>
              <dt className="text-[var(--text-muted)] font-medium">Deadline</dt>
              <dd className="text-[var(--text-primary)] font-semibold">
                {viewTask.dueAt && can(role, 'seeDeadline', viewTask, meId) ? formatDueDate(viewTask.dueAt) : 'No deadline'}
              </dd>
              <dt className="text-[var(--text-muted)] font-medium">Status</dt>
              <dd className="text-[var(--text-primary)] font-semibold">{isTaskDone(viewTask) ? 'Done' : 'In progress'}</dd>
            </dl>
            <div className="pt-2 flex items-center justify-end gap-2">
              {can(role, 'edit', viewTask, meId) && (
                <button
                  type="button"
                  onClick={() => { const t = viewTask; setViewTask(null); openTaskModal(t); }}
                  className="px-4 py-2 rounded-full border border-[var(--border)] text-xs font-bold text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors cursor-pointer flex items-center gap-1.5"
                >
                  <Pencil size={12} />
                  <span>Edit</span>
                </button>
              )}
              {can(role, 'finish', viewTask, meId) && (
                <button
                  type="button"
                  onClick={() => { const t = viewTask; setViewTask(null); setFinishTarget(t); }}
                  className="px-4 py-2 rounded-full bg-[var(--success)] text-white text-xs font-bold hover:opacity-90 transition-opacity cursor-pointer flex items-center gap-1.5"
                >
                  <Check size={12} strokeWidth={3} />
                  <span>Finish</span>
                </button>
              )}
            </div>
          </div>
        )}
      </Modal>

      <ConfirmDialog
        isOpen={Boolean(finishTarget)}
        onClose={() => setFinishTarget(null)}
        title="Finish this task?"
        body={`"${finishTarget?.title || ''}" will move to Done. You can reopen it later.`}
        confirmLabel="Finish"
        cancelLabel="Not yet"
        onConfirm={handleFinishTask}
      />

      <ConfirmDialog
        isOpen={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title="Delete this task?"
        body={`"${deleteTarget?.title || ''}" will be removed for everyone in the group.`}
        confirmLabel="Delete"
        cancelLabel="Cancel"
        destructive
        onConfirm={handleDeleteTask}
      />

      {/* ========================================================================= */}
      {/* MODAL: IMAGE LIGHTBOX EXPANDER */}
      {/* ========================================================================= */}
      {lightboxImage && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-8 bg-black/80 backdrop-blur-sm animate-in fade-in"
          onClick={() => setLightboxImage(null)}
          role="dialog"
          aria-label={lightboxImage.title || 'Image preview'}
        >
          {/* Close sits over the backdrop, not the image, so it never covers content */}
          <button
            type="button"
            onClick={() => setLightboxImage(null)}
            aria-label="Close preview"
            className="absolute top-4 right-4 w-10 h-10 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center transition-colors"
          >
            <X size={20} />
          </button>

          <figure
            className="max-w-full max-h-full flex flex-col items-center gap-3"
            onClick={(e) => e.stopPropagation()}
          >
            <img
              src={lightboxImage.url}
              alt={lightboxImage.title || 'Shared image'}
              className="block max-w-full max-h-[80dvh] w-auto h-auto object-contain rounded-xl"
            />
            <figcaption className="text-center">
              <p className="font-bricolage text-sm font-semibold text-white/90 truncate max-w-[80vw]">
                {lightboxImage.title}
              </p>
              {lightboxImage.sizeBytes && (
                <p className="font-mono text-[11px] text-white/50 mt-0.5">
                  {formatBytes(lightboxImage.sizeBytes)}
                </p>
              )}
            </figcaption>
          </figure>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL: GROUP INFO & SETTINGS */}
      {/* ========================================================================= */}

      {/* Phone: long-press a message for its actions (WS-11) */}
      {actionSheetMsg && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-[var(--modal-backdrop)] backdrop-blur-xs animate-in fade-in duration-150"
          onClick={() => setActionSheetMsg(null)}
          role="dialog"
          aria-label="Message actions"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md bg-[var(--bg-card)] border-t border-[var(--border)] rounded-t-2xl p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] shadow-[var(--shadow-popover)] animate-in slide-in-from-bottom duration-200"
          >
            <button
              type="button"
              onClick={() => beginReply(actionSheetMsg)}
              className="w-full flex items-center gap-3 px-3 min-h-[48px] rounded-xl text-sm font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
            >
              <Reply size={18} className="text-[var(--accent)]" />
              <span>Reply</span>
            </button>
            <button
              type="button"
              onClick={() => setActionSheetMsg(null)}
              className="w-full flex items-center justify-center px-3 min-h-[44px] rounded-xl text-sm font-semibold text-[var(--text-muted)] hover:bg-[var(--bg-hover)] cursor-pointer"
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      <LeaveGroupDialog
        isOpen={leaveOpen}
        onClose={() => setLeaveOpen(false)}
        group={group}
        currentUserId={meId}
        onLeft={onGroupRemoved}
        onError={(t) => setToastMessage(t)}
      />

      {/* ========================================================================= */}
      {/* FLOATING TOAST NOTIFICATION */}
      {/* ========================================================================= */}
      <Toast message={toastMessage} onClose={() => setToastMessage(null)} />

      {/* ========================================================================= */}
      {/* PUBLIC PROFILE POPOVER */}
      {/* ========================================================================= */}
      {activePopover && (
        <PublicProfilePopover
          userId={activePopover.user?.id}
          presence={memberList.find((m) => m.id === activePopover.user?.id)?.presence}
          currentUserId={meId}
          anchorEl={activePopover.anchorEl}
          onClose={() => setActivePopover(null)}
          onNavigateToProfile={() => {
            setActivePopover(null);
            if (onOpenProfile) onOpenProfile('profile');
          }}
          onNavigateToPublicProfile={(uid) => {
            setActivePopover(null);
            if (onOpenPublicProfile) onOpenPublicProfile(uid);
          }}
        />
      )}

    </div>
  );
}
