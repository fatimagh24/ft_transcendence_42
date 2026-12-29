package com.halaqa.halaqabackend.notification;

import com.halaqa.halaqabackend.notification.entity.NotificationType;
import com.halaqa.halaqabackend.user.entity.MessagesMode;
import com.halaqa.halaqabackend.user.entity.UserSetting;

import java.time.Instant;
import java.time.LocalTime;
import java.time.ZoneId;

// What a recipient gets for one notification, checked at delivery time (§10.3):
// pause, then quiet hours, then the row's channel switch, then messagesMode for chat.
final class NotificationRules {

    record Decision(boolean inApp, boolean held, boolean email) {

        static final Decision NOTHING = new Decision(false, false, false);
    }

    private NotificationRules() {
    }

    // alwaysOn: MEMBER_REMOVED, GROUP_DELETED and being made owner skip the switches, never the hold.
    static Decision decide(UserSetting s, NotificationType type, boolean alwaysOn, Instant now) {
        if (!alwaysOn && !modeAllows(s.getMessagesMode(), type)) {
            return Decision.NOTHING;
        }
        boolean inApp = alwaysOn || inAppSwitch(s, type);
        boolean email = alwaysOn || emailSwitch(s, type);
        if (!inApp && !email) {
            return Decision.NOTHING;
        }
        // A held row waits for the bell; its email is dropped, not delayed.
        boolean held = held(s, now);
        return new Decision(inApp, held && inApp, email && !held);
    }

    static boolean alwaysOn(NotificationType type) {
        return type == NotificationType.MEMBER_REMOVED || type == NotificationType.GROUP_DELETED;
    }

    static boolean held(UserSetting s, Instant now) {
        return paused(s, now) || quiet(s, now);
    }

    static boolean paused(UserSetting s, Instant now) {
        return s.getPauseUntil() != null && now.isBefore(s.getPauseUntil());
    }

    // The window may cross midnight (22:00–07:00); start == end is no window at all.
    static boolean quiet(UserSetting s, Instant now) {
        if (!s.isQuietHoursEnabled()) {
            return false;
        }
        LocalTime start = s.getQuietHoursStart();
        LocalTime end = s.getQuietHoursEnd();
        if (start.equals(end)) {
            return false;
        }
        LocalTime time = now.atZone(ZoneId.of(s.getTimeZone())).toLocalTime();
        return start.isBefore(end)
                ? !time.isBefore(start) && time.isBefore(end)
                : !time.isBefore(start) || time.isBefore(end);
    }

    private static boolean modeAllows(MessagesMode mode, NotificationType type) {
        return switch (type) {
            case MESSAGES -> mode == MessagesMode.ALL;
            case MENTION -> mode != MessagesMode.OFF;
            default -> true;
        };
    }

    private static boolean inAppSwitch(UserSetting s, NotificationType type) {
        return switch (type) {
            case MESSAGES, MENTION -> s.isMessagesInApp();
            case TASK_ASSIGNED -> s.isTaskAssignedInApp();
            case TASK_DUE -> s.isTaskDueInApp();
            case TASK_DELETED, TASK_UPDATED -> s.isTaskUpdatesInApp();
            case MEMBER_JOINED, ROLE_CHANGED, GROUP_UPDATED, FILE_ADDED, FILE_REMOVED, MEMBER_LEFT -> s.isGroupActivityInApp();
            case JOIN_REQUEST -> s.isJoinRequestsInApp();
            case CONNECTION -> s.isConnectionsInApp();
            case MEMBER_REMOVED, GROUP_DELETED -> true;
        };
    }

    private static boolean emailSwitch(UserSetting s, NotificationType type) {
        return switch (type) {
            case MESSAGES, MENTION -> s.isMessagesEmail();
            case TASK_ASSIGNED -> s.isTaskAssignedEmail();
            case TASK_DUE -> s.isTaskDueEmail();
            case TASK_DELETED, TASK_UPDATED -> s.isTaskUpdatesEmail();
            case MEMBER_JOINED, ROLE_CHANGED, GROUP_UPDATED, FILE_ADDED, FILE_REMOVED, MEMBER_LEFT -> s.isGroupActivityEmail();
            case JOIN_REQUEST -> s.isJoinRequestsEmail();
            case CONNECTION -> s.isConnectionsEmail();
            case MEMBER_REMOVED, GROUP_DELETED -> true;
        };
    }
}
