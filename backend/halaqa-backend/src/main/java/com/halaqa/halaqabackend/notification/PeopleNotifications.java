package com.halaqa.halaqabackend.notification;

import com.halaqa.halaqabackend.connection.event.ConnectionEvents;
import com.halaqa.halaqabackend.file.event.FileAdded;
import com.halaqa.halaqabackend.file.event.FileRemoved;
import com.halaqa.halaqabackend.file.repository.FileRepository;
import com.halaqa.halaqabackend.group.repository.GroupMemberRepository;
import com.halaqa.halaqabackend.group.repository.GroupRepository;
import com.halaqa.halaqabackend.notification.entity.NotificationType;
import com.halaqa.halaqabackend.notification.entity.TargetType;
import com.halaqa.halaqabackend.user.repository.UserRepository;
import org.springframework.stereotype.Component;
import org.springframework.transaction.event.TransactionalEventListener;

import java.util.List;

// CONNECTION (a request arrived; yours was accepted) and FILE_ADDED (§10.3).
@Component
class PeopleNotifications {

    private final NotificationService notifications;
    private final UserRepository users;
    private final GroupRepository groups;
    private final GroupMemberRepository members;
    private final FileRepository files;
    private final SafeRun safe;

    PeopleNotifications(NotificationService notifications, UserRepository users, GroupRepository groups,
                        GroupMemberRepository members, FileRepository files, SafeRun safe) {
        this.notifications = notifications;
        this.users = users;
        this.groups = groups;
        this.members = members;
        this.files = files;
        this.safe = safe;
    }

    @TransactionalEventListener
    void connectionRequested(ConnectionEvents.Requested e) {
        safe.run("CONNECTION", () -> notifications.emit(
                new Draft(NotificationType.CONNECTION, name(e.fromUserId()) + " sent you a connection request", null,
                        null, e.fromUserId(), TargetType.PROFILE, e.fromUserId()),
                List.of(e.toUserId())));
    }

    @TransactionalEventListener
    void connectionAccepted(ConnectionEvents.Accepted e) {
        safe.run("CONNECTION", () -> notifications.emit(
                new Draft(NotificationType.CONNECTION, name(e.accepterId()) + " accepted your connection request", null,
                        null, e.accepterId(), TargetType.PROFILE, e.accepterId()),
                List.of(e.requesterId())));
    }

    @TransactionalEventListener
    void fileAdded(FileAdded e) {
        safe.run("FILE_ADDED", () -> groups.findById(e.groupId()).ifPresent(group ->
                files.findById(e.fileId()).ifPresent(file -> notifications.emit(
                        new Draft(NotificationType.FILE_ADDED,
                                name(e.actorId()) + " added " + shortName(file.getName()) + " to " + group.getName(),
                                group.getId(), group.getName(), e.actorId(), TargetType.WORKSPACE, group.getId()),
                        members.findUserIds(group.getId())))));
    }

    @TransactionalEventListener
    void fileRemoved(FileRemoved e) {
        safe.run("FILE_REMOVED", () -> groups.findById(e.groupId()).ifPresent(group -> notifications.emit(
                new Draft(NotificationType.FILE_REMOVED, name(e.actorId()) + " removed " + shortName(e.fileName())
                        + " from " + group.getName(), group.getId(), group.getName(), e.actorId(),
                        TargetType.WORKSPACE, group.getId()), members.findUserIds(group.getId()))));
    }

    private static String shortName(String name) {
        return name.codePointCount(0, name.length()) > 80 ? name.substring(0, name.offsetByCodePoints(0, 80)) + "..." : name;
    }

    private String name(String userId) {
        return users.findById(userId).map(user -> user.getName()).orElse("Someone");
    }
}
