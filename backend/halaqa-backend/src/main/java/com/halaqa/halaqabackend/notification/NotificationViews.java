package com.halaqa.halaqabackend.notification;

import com.halaqa.halaqabackend.notification.dto.NotificationResponse;
import com.halaqa.halaqabackend.notification.entity.Notification;
import com.halaqa.halaqabackend.user.PersonFactory;

final class NotificationViews {

    private NotificationViews() {
    }

    // time is when the row reached the bell: a held row shows when it was released,
    // a MESSAGES row when it was last bumped.
    static NotificationResponse view(Notification n) {
        return new NotificationResponse(
                n.getId(),
                n.getType(),
                n.getTitle(),
                n.getGroup() == null ? null : n.getGroup().getId(),
                n.getGroupName(),
                n.getActor() == null ? null : PersonFactory.from(n.getActor()),
                new NotificationResponse.Target(n.getTargetType(), n.getTargetId()),
                n.getDeliverAt(),
                n.isRead(),
                n.getCount());
    }
}
