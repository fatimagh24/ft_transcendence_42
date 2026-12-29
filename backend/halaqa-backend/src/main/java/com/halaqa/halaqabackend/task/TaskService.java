package com.halaqa.halaqabackend.task;

import com.halaqa.halaqabackend.common.exception.BadRequestException;
import com.halaqa.halaqabackend.common.exception.ConflictException;
import com.halaqa.halaqabackend.common.exception.ForbiddenException;
import com.halaqa.halaqabackend.common.exception.NotFoundException;
import com.halaqa.halaqabackend.common.json.JsonFields;
import com.halaqa.halaqabackend.group.GroupAccess;
import com.halaqa.halaqabackend.group.GroupPermissions;
import com.halaqa.halaqabackend.group.dto.IdResponse;
import com.halaqa.halaqabackend.group.entity.Group;
import com.halaqa.halaqabackend.group.entity.GroupMember;
import com.halaqa.halaqabackend.group.entity.GroupMemberId;
import com.halaqa.halaqabackend.group.repository.GroupMemberRepository;
import com.halaqa.halaqabackend.task.dto.CreateTaskRequest;
import com.halaqa.halaqabackend.task.dto.TaskResponse;
import com.halaqa.halaqabackend.task.entity.Task;
import com.halaqa.halaqabackend.task.entity.TaskStatus;
import com.halaqa.halaqabackend.task.event.TaskEvents;
import com.halaqa.halaqabackend.task.repository.TaskRepository;
import com.halaqa.halaqabackend.user.PersonFactory;
import com.halaqa.halaqabackend.user.entity.User;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.JsonNode;

import java.time.Clock;
import java.time.Instant;
import java.time.format.DateTimeParseException;
import java.util.List;
import java.util.Map;
import java.util.Objects;

import static com.halaqa.halaqabackend.group.GroupPermissions.Action.MANAGE_TASKS;

@Service
public class TaskService {

    // LIMITS.TASK_NAME_MAX and LIMITS.TASKS_PER_PERSON_MAX in the frontend.
    static final int TITLE_MAX = 80;
    static final int OPEN_PER_PERSON_MAX = 10;

    private final TaskRepository tasks;
    private final GroupMemberRepository members;
    private final GroupAccess access;
    private final ApplicationEventPublisher events;
    private final Clock clock;

    public TaskService(TaskRepository tasks, GroupMemberRepository members, GroupAccess access,
                       ApplicationEventPublisher events, Clock clock) {
        this.tasks = tasks;
        this.members = members;
        this.access = access;
        this.events = events;
        this.clock = clock;
    }

    @Transactional(readOnly = true)
    public List<TaskResponse> mine(String userId) {
        return tasks.findMine(userId).stream().map(task -> view(task, true)).toList();
    }

    @Transactional(readOnly = true)
    public List<TaskResponse> board(String userId, String groupId) {
        GroupMember me = access.member(groupId, userId);
        return tasks.findBoard(groupId).stream().map(task -> view(task, maySeeDeadline(me, task))).toList();
    }

    // The cap is a count rule, so every write queues on the group row (as joins do for seats).
    @Transactional
    public TaskResponse create(String userId, String groupId, CreateTaskRequest request) {
        Group group = access.lockedGroup(groupId);
        GroupMember me = access.allowed(groupId, userId, MANAGE_TASKS);
        Task task = new Task();
        task.setGroup(group);
        task.setTitle(title(request.title()));
        task.setDueAt(dueAt(request.dueAt()));
        task.setAssignee(assignee(groupId, request.assigneeId()));
        task.setCreatedBy(me.getUser());
        requireUnderCap(task);
        tasks.saveAndFlush(task);
        group.setLastActiveAt(clock.instant());
        events.publishEvent(new TaskEvents.Created(groupId, task.getId(), userId, idOf(task.getAssignee())));
        return view(task, true);
    }

    @Transactional
    public TaskResponse update(String userId, String groupId, String taskId, JsonNode body) {
        JsonNode patch = JsonFields.object(body);
        Group group = access.lockedGroup(groupId);
        GroupMember me = access.member(groupId, userId);
        Task task = tasks.findInGroup(taskId, groupId).orElseThrow(TaskService::taskNotFound);

        // Permission comes from the task as stored, before anything in the patch is applied.
        for (Map.Entry<String, JsonNode> entry : patch.properties()) {
            switch (entry.getKey()) {
                case "title", "dueAt", "assigneeId" -> access.require(me, MANAGE_TASKS);
                case "status" -> {
                    if (!mayFinish(task, userId)) {
                        throw new ForbiddenException("Only the person this task is assigned to can finish or reopen it.",
                                "status");
                    }
                }
                default -> throw new BadRequestException("Unknown field.", entry.getKey());
            }
        }

        String previousAssignee = idOf(task.getAssignee());
        String previousTitle = task.getTitle();
        Instant previousDue = task.getDueAt();
        TaskStatus previousStatus = task.getStatus();
        for (Map.Entry<String, JsonNode> entry : patch.properties()) {
            String key = entry.getKey();
            JsonNode value = entry.getValue();
            switch (key) {
                case "title" -> task.setTitle(title(JsonFields.text(value, key)));
                case "dueAt" -> task.setDueAt(dueAt(JsonFields.text(value, key)));
                case "assigneeId" -> task.setAssignee(assignee(groupId, JsonFields.text(value, key)));
                default -> task.setStatus(status(JsonFields.text(value, key)));
            }
        }

        String assignee = idOf(task.getAssignee());
        boolean reassigned = !Objects.equals(previousAssignee, assignee);
        boolean finished = previousStatus == TaskStatus.IN_PROGRESS && task.getStatus() == TaskStatus.DONE;
        boolean reopened = previousStatus == TaskStatus.DONE && task.getStatus() == TaskStatus.IN_PROGRESS;
        boolean edited = reassigned || !previousTitle.equals(task.getTitle()) || !previousDue.equals(task.getDueAt());
        if (reassigned || !previousDue.equals(task.getDueAt())) {
            // a new deadline or a new assignee earns a fresh TASK_DUE reminder (§10.3)
            task.setDueNotifiedAt(null);
        }
        if (reassigned || reopened) {
            requireUnderCap(task);
        }
        if (edited || finished || reopened) {
            group.setLastActiveAt(clock.instant());
            events.publishEvent(new TaskEvents.Updated(groupId, taskId, userId, assignee, previousAssignee,
                    edited, finished, reopened));
        }
        return view(task, maySeeDeadline(me, task));
    }

    @Transactional
    public IdResponse delete(String userId, String groupId, String taskId) {
        Group group = access.lockedGroup(groupId);
        access.allowed(groupId, userId, MANAGE_TASKS);
        Task task = tasks.findInGroup(taskId, groupId).orElseThrow(TaskService::taskNotFound);
        tasks.delete(task);
        group.setLastActiveAt(clock.instant());
        events.publishEvent(new TaskEvents.Deleted(groupId, taskId, userId, task.getTitle(), idOf(task.getAssignee())));
        return new IdResponse(taskId);
    }

    // "Finish" and "reopen" (§6.2): the assignee only, leaders included; anyone in the group for an Everyone task.
    private static boolean mayFinish(Task task, String userId) {
        return task.getAssignee() == null || task.getAssignee().getId().equals(userId);
    }

    // Deadline visibility (§6.2): leaders see every deadline, a member only on tasks they may finish.
    private static boolean maySeeDeadline(GroupMember me, Task task) {
        return GroupPermissions.isLeader(me.getRole()) || mayFinish(task, me.getId().getUserId());
    }

    private void requireUnderCap(Task task) {
        User assignee = task.getAssignee();
        if (assignee == null || task.getStatus() == TaskStatus.DONE) {
            return;
        }
        String except = task.getId() == null ? "" : task.getId();
        if (tasks.countOpen(task.getGroup().getId(), assignee.getId(), except) >= OPEN_PER_PERSON_MAX) {
            throw new ConflictException("%s already has %d open tasks".formatted(assignee.getName(), OPEN_PER_PERSON_MAX),
                    "assigneeId");
        }
    }

    private User assignee(String groupId, String assigneeId) {
        if (assigneeId == null || assigneeId.isBlank()) {
            return null;
        }
        return members.findById(new GroupMemberId(groupId, assigneeId))
                .map(GroupMember::getUser)
                .orElseThrow(() -> new BadRequestException("Pick a group member", "assigneeId"));
    }

    private static String title(String title) {
        String trimmed = title == null ? "" : title.strip();
        if (trimmed.isEmpty()) {
            throw new BadRequestException("Give the task a title", "title");
        }
        if (trimmed.length() > TITLE_MAX) {
            throw new BadRequestException("Title must be at most %d characters.".formatted(TITLE_MAX), "title");
        }
        return trimmed;
    }

    private static Instant dueAt(String dueAt) {
        if (dueAt == null || dueAt.isBlank()) {
            throw new BadRequestException("Pick a deadline", "dueAt");
        }
        try {
            return Instant.parse(dueAt.strip());
        } catch (DateTimeParseException e) {
            throw new BadRequestException("The deadline must be a date and time like 2026-09-16T21:00:00Z.", "dueAt");
        }
    }

    private static TaskStatus status(String status) {
        if ("IN_PROGRESS".equals(status)) {
            return TaskStatus.IN_PROGRESS;
        }
        if ("DONE".equals(status)) {
            return TaskStatus.DONE;
        }
        throw new BadRequestException("Status must be IN_PROGRESS or DONE.", "status");
    }

    private static TaskResponse view(Task task, boolean showDeadline) {
        return new TaskResponse(task.getId(), task.getGroup().getId(), task.getGroup().getName(), task.getTitle(),
                task.getAssignee() == null ? null : PersonFactory.from(task.getAssignee()), task.getStatus(),
                showDeadline ? task.getDueAt() : null, PersonFactory.from(task.getCreatedBy()), task.getCreatedAt());
    }

    private static String idOf(User user) {
        return user == null ? null : user.getId();
    }

    private static NotFoundException taskNotFound() {
        return new NotFoundException("Task not found.", "id");
    }
}
