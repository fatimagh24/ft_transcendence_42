package com.halaqa.halaqabackend.notification.dto;

import com.halaqa.halaqabackend.common.dto.Person;
import com.halaqa.halaqabackend.notification.entity.NotificationType;
import com.halaqa.halaqabackend.notification.entity.TargetType;

import java.time.Instant;

// The §10.3 row. count is an integer on MESSAGES and null everywhere else.
public record NotificationResponse(
        String id,
        NotificationType type,
        String title,
        String groupId,
        String groupName,
        Person actor,
        Target target,
        Instant time,
        boolean read,
        Integer count) {

    public record Target(TargetType type, String id) {
    }
}
