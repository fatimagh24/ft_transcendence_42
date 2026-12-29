package com.halaqa.halaqabackend.notification;

import com.halaqa.halaqabackend.group.repository.GroupMemberRepository;
import com.halaqa.halaqabackend.notification.entity.NotificationType;
import com.halaqa.halaqabackend.notification.entity.TargetType;
import com.halaqa.halaqabackend.task.entity.Task;
import com.halaqa.halaqabackend.task.repository.TaskRepository;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.transaction.support.TransactionTemplate;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.List;

// TASK_DUE, once per task, when its deadline is 24 hours away or less (§10.3).
@Component
public class TaskDueReminders {

    static final Duration AHEAD = Duration.ofHours(24);

    private final TaskRepository tasks;
    private final GroupMemberRepository members;
    private final NotificationService notifications;
    private final TransactionTemplate tx;
    private final SafeRun safe;
    private final Clock clock;

    TaskDueReminders(TaskRepository tasks, GroupMemberRepository members, NotificationService notifications,
                     TransactionTemplate tx, SafeRun safe, Clock clock) {
        this.tasks = tasks;
        this.members = members;
        this.notifications = notifications;
        this.tx = tx;
        this.safe = safe;
        this.clock = clock;
    }

    @Scheduled(fixedDelay = 60_000, initialDelay = 30_000)
    public void run() {
        Instant now = clock.instant();
        for (String id : tasks.findDueSoon(now, now.plus(AHEAD))) {
            safe.run("TASK_DUE", () -> remind(id, now));
        }
    }

    private void remind(String taskId, Instant now) {
        Task task = tx.execute(status -> tasks.claimDueReminder(taskId, now) == 1
                ? tasks.findWithGroup(taskId).orElse(null)
                : null);
        if (task == null) {
            return;
        }
        String groupId = task.getGroup().getId();
        List<String> recipients = task.getAssignee() == null
                ? members.findUserIds(groupId)
                : List.of(task.getAssignee().getId());
        notifications.emit(new Draft(NotificationType.TASK_DUE, "\"" + task.getTitle() + "\" is due within 24 hours",
                groupId, task.getGroup().getName(), null, TargetType.WORKSPACE, groupId), recipients);
    }
}
