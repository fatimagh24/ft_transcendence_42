package com.halaqa.halaqabackend.notification;

import com.halaqa.halaqabackend.group.entity.Group;
import com.halaqa.halaqabackend.group.repository.GroupMemberRepository;
import com.halaqa.halaqabackend.group.repository.GroupRepository;
import com.halaqa.halaqabackend.notification.entity.NotificationType;
import com.halaqa.halaqabackend.notification.entity.TargetType;
import com.halaqa.halaqabackend.task.entity.Task;
import com.halaqa.halaqabackend.task.event.TaskEvents;
import com.halaqa.halaqabackend.task.repository.TaskRepository;
import com.halaqa.halaqabackend.user.repository.UserRepository;
import org.springframework.stereotype.Component;
import org.springframework.transaction.event.TransactionalEventListener;

import java.util.List;
import java.util.Objects;

@Component
class TaskNotifications {

    private final NotificationService notifications;
    private final TaskRepository tasks;
    private final GroupRepository groups;
    private final GroupMemberRepository members;
    private final UserRepository users;
    private final SafeRun safe;

    TaskNotifications(NotificationService notifications, TaskRepository tasks, GroupRepository groups,
                      GroupMemberRepository members, UserRepository users, SafeRun safe) {
        this.notifications = notifications;
        this.tasks = tasks;
        this.groups = groups;
        this.members = members;
        this.users = users;
        this.safe = safe;
    }

    @TransactionalEventListener
    void created(TaskEvents.Created e) {
        safe.run("TASK_ASSIGNED", () -> withTask(e, (group, title) -> {
            String action = e.assigneeId() == null ? " added " + title + " for everyone" : " assigned you " + title;
            notifications.emit(draft(NotificationType.TASK_ASSIGNED, name(e.actorId()) + action, group, e.actorId()),
                    recipients(group, e.assigneeId()));
        }));
    }

    @TransactionalEventListener
    void updated(TaskEvents.Updated e) {
        safe.run("TASK_UPDATED", () -> withTask(e, (group, title) -> {
            String actor = name(e.actorId());
            boolean movedOnto = e.assigneeId() != null && !Objects.equals(e.assigneeId(), e.previousAssigneeId());
            if (movedOnto) {
                notifications.emit(draft(NotificationType.TASK_ASSIGNED, actor + " assigned you " + title, group,
                        e.actorId()), List.of(e.assigneeId()));
            }
            if (e.finished()) {
                notifications.emit(draft(NotificationType.TASK_UPDATED, actor + " finished " + title, group,
                        e.actorId()), members.findLeaderIds(group.getId()));
            }
            if (!movedOnto && (e.reopened() || e.edited())) {
                String what = e.reopened() ? " reopened " : " edited ";
                notifications.emit(draft(NotificationType.TASK_UPDATED, actor + what + title, group, e.actorId()),
                        recipients(group, e.assigneeId()));
            }
        }));
    }

    @TransactionalEventListener
    void deleted(TaskEvents.Deleted e) {
        safe.run("TASK_DELETED", () -> groups.findById(e.groupId()).ifPresent(group -> notifications.emit(
                draft(NotificationType.TASK_DELETED, name(e.actorId()) + " deleted \"" + e.title() + "\"", group, e.actorId()),
                recipients(group, e.assigneeId()))));
    }

    private List<String> recipients(Group group, String assigneeId) {
        return assigneeId == null ? members.findUserIds(group.getId()) : List.of(assigneeId);
    }

    private interface TaskWork {
        void run(Group group, String quotedTitle);
    }

    private void withTask(TaskEvents e, TaskWork work) {
        Task task = tasks.findById(e.taskId()).orElse(null);
        Group group = groups.findById(e.groupId()).orElse(null);
        if (task != null && group != null) {
            work.run(group, "\"" + task.getTitle() + "\"");
        }
    }

    private String name(String userId) {
        return users.findById(userId).map(user -> user.getName()).orElse("Someone");
    }

    private static Draft draft(NotificationType type, String title, Group group, String actorId) {
        return new Draft(type, title, group.getId(), group.getName(), actorId, TargetType.WORKSPACE, group.getId());
    }
}
