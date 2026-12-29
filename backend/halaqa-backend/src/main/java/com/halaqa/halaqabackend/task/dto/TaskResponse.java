package com.halaqa.halaqabackend.task.dto;

import com.halaqa.halaqabackend.common.dto.Person;
import com.halaqa.halaqabackend.task.entity.TaskStatus;

import java.time.Instant;

// §6.1. assignee null = Everyone; dueAt null = hidden from this viewer (§6.2 deadline visibility).
public record TaskResponse(
        String id,
        String groupId,
        String groupName,
        String title,
        Person assignee,
        TaskStatus status,
        Instant dueAt,
        Person createdBy,
        Instant createdAt) {
}
