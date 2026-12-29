import { isTaskDone } from '../data/tasks';
import { isLeaderOrOwner } from './groupPermissions';

/**
 * The one task permission table (WS-17, contract §6.2).
 *
 *   LEADER  add, edit, delete any task; finish own tasks only.
 *   MEMBER  finish own tasks only.
 *
 * An "Everyone" task (`assignee: null`, N-13) is everyone's: any member may
 * finish it, see its deadline and open it.
 *
 * `seeDeadline` is WS-19: a member sees deadlines on their own tasks only, the
 * leader sees every deadline. This is a display rule — the server still has
 * to strip the field for it to be private. `view` (N-04) follows the same
 * rule so the click and the deadline can never disagree.
 *
 * `reopen` undoes a finish (TASK-05, Run 43 — replaces the one-way rule of
 * WS-13): the same people who may finish a task may put it back. `role` is
 * `group.membership.role`, never a name comparison.
 *
 * @param {'OWNER'|'LEADER'|'MEMBER'|undefined} role  OWNER counts as LEADER here
 * @param {'add'|'edit'|'delete'|'finish'|'reopen'|'seeDeadline'|'view'} action
 * @param {{assignee?: {id?: string}|null, status?: string}} [task]
 * @param {string} [meId]
 * @returns {boolean}
 */
export function can(role, action, task, meId) {
  const leader = isLeaderOrOwner(role);
  const everyone = task ? task.assignee === null : false;
  const mine = everyone || (Boolean(meId) && task?.assignee?.id === meId);
  switch (action) {
    case 'add':
    case 'edit':
    case 'delete':
      return leader;
    case 'finish':
      return mine && !isTaskDone(task);
    case 'reopen':
      return mine && isTaskDone(task);
    case 'seeDeadline':
    case 'view':
      return leader || mine;
    default:
      return false;
  }
}
