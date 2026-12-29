package com.halaqa.halaqabackend.notification;

import com.halaqa.halaqabackend.notification.entity.NotificationType;
import com.halaqa.halaqabackend.notification.entity.TargetType;

// One notification as its source describes it; NotificationService decides who actually gets it.
public record Draft(NotificationType type, String title, String groupId, String groupName, String actorId,
                    TargetType targetType, String targetId) {
}
