package com.halaqa.halaqabackend.task.dto;

// dueAt stays text so a missing or malformed deadline gets our 400 field "dueAt", not a parse error.
public record CreateTaskRequest(String title, String assigneeId, String dueAt) {
}
