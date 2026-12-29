package com.halaqa.halaqabackend.task.event;

// Every task write, for the board broadcast (§8.3) and the task notifications (§10.3), after commit.
public sealed interface TaskEvents {

    String groupId();

    String taskId();

    record Created(String groupId, String taskId, String actorId, String assigneeId) implements TaskEvents {
    }

    // edited: title, deadline or assignee changed; finished / reopened: the status moved that way.
    record Updated(String groupId, String taskId, String actorId, String assigneeId, String previousAssigneeId,
                   boolean edited, boolean finished, boolean reopened) implements TaskEvents {
    }

    record Deleted(String groupId, String taskId, String actorId, String title, String assigneeId) implements TaskEvents {
    }
}
