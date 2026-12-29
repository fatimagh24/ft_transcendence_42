package com.halaqa.halaqabackend.notification;

import com.halaqa.halaqabackend.group.entity.Group;
import com.halaqa.halaqabackend.group.entity.GroupRole;
import com.halaqa.halaqabackend.group.event.GroupEvents;
import com.halaqa.halaqabackend.group.repository.GroupMemberRepository;
import com.halaqa.halaqabackend.group.repository.GroupRepository;
import com.halaqa.halaqabackend.notification.entity.NotificationType;
import com.halaqa.halaqabackend.notification.entity.TargetType;
import com.halaqa.halaqabackend.user.entity.User;
import com.halaqa.halaqabackend.user.repository.UserRepository;
import org.springframework.stereotype.Component;
import org.springframework.transaction.event.TransactionalEventListener;

import java.util.List;
import java.util.Set;
import java.util.function.Consumer;

// Group activity, membership and join requests (§10.3), once the change committed.
@Component
class GroupNotifications {

    private final NotificationService notifications;
    private final GroupRepository groups;
    private final GroupMemberRepository members;
    private final UserRepository users;
    private final SafeRun safe;

    GroupNotifications(NotificationService notifications, GroupRepository groups, GroupMemberRepository members,
                       UserRepository users, SafeRun safe) {
        this.notifications = notifications;
        this.groups = groups;
        this.members = members;
        this.users = users;
        this.safe = safe;
    }

    @TransactionalEventListener
    void memberJoined(GroupEvents.MemberJoined e) {
        safe.run("MEMBER_JOINED", () -> group(e.groupId(), group -> notifications.emit(
                draft(NotificationType.MEMBER_JOINED, name(e.userId()) + " joined " + group.getName(), group,
                        e.userId(), TargetType.GROUP),
                others(group, e.userId()))));
    }

    @TransactionalEventListener
    void memberLeft(GroupEvents.MemberLeft e) {
        safe.run("MEMBER_LEFT", () -> group(e.groupId(), group -> notifications.emit(
                draft(NotificationType.MEMBER_LEFT, name(e.userId()) + " left " + group.getName(), group,
                        e.userId(), TargetType.GROUP),
                others(group, e.userId()))));
    }

    @TransactionalEventListener
    void memberRemoved(GroupEvents.MemberRemoved e) {
        safe.run("MEMBER_REMOVED", () -> group(e.groupId(), group -> notifications.emit(
                draft(NotificationType.MEMBER_REMOVED, "You were removed from " + group.getName(), group,
                        e.actorId(), TargetType.GROUP),
                List.of(e.userId()))));
    }

    @TransactionalEventListener
    void roleChanged(GroupEvents.RoleChanged e) {
        safe.run("ROLE_CHANGED", () -> group(e.groupId(), group -> {
            String actor = name(e.actorId());
            boolean handedOver = users.findById(e.actorId()).map(User::isDeleted).orElse(true);
            String title = switch (e.role()) {
                case OWNER -> handedOver
                        ? "You are now the owner of " + group.getName()
                        : actor + " made you the owner of " + group.getName();
                case LEADER -> actor + " made you a leader in " + group.getName();
                case MEMBER -> actor + " changed your role to member in " + group.getName();
            };
            Set<String> alwaysOn = e.role() == GroupRole.OWNER ? Set.of(e.userId()) : Set.of();
            notifications.emit(draft(NotificationType.ROLE_CHANGED, title, group, e.actorId(), TargetType.GROUP),
                    List.of(e.userId()), alwaysOn);
        }));
    }

    @TransactionalEventListener
    void groupUpdated(GroupEvents.GroupUpdated e) {
        if (!e.notable()) {
            return;
        }
        safe.run("GROUP_UPDATED", () -> group(e.groupId(), group -> notifications.emit(
                draft(NotificationType.GROUP_UPDATED, name(e.actorId()) + " updated " + group.getName(), group,
                        e.actorId(), TargetType.GROUP),
                others(group, e.actorId()))));
    }

    // The group is gone: the row keeps its name, and its group id only as the target.
    @TransactionalEventListener
    void groupDeleted(GroupEvents.GroupDeleted e) {
        safe.run("GROUP_DELETED", () -> notifications.emit(
                new Draft(NotificationType.GROUP_DELETED, e.groupName() + " was deleted", null, e.groupName(),
                        e.actorId(), TargetType.GROUP, e.groupId()),
                e.formerMemberIds()));
    }

    @TransactionalEventListener
    void joinRequested(GroupEvents.JoinRequested e) {
        safe.run("JOIN_REQUEST", () -> group(e.groupId(), group -> notifications.emit(
                draft(NotificationType.JOIN_REQUEST, name(e.userId()) + " asked to join " + group.getName(), group,
                        e.userId(), TargetType.REQUESTS),
                members.findLeaderIds(group.getId()))));
    }

    @TransactionalEventListener
    void joinRequestDecided(GroupEvents.JoinRequestDecided e) {
        safe.run("JOIN_REQUEST", () -> group(e.groupId(), group -> {
            Draft draft;
            if (e.admitted()) {
                draft = draft(NotificationType.JOIN_REQUEST, "A seat opened: you are now in " + group.getName(), group,
                        e.actorId(), TargetType.WORKSPACE);
            } else if (e.approved()) {
                draft = draft(NotificationType.JOIN_REQUEST, "Your request to join " + group.getName() + " was approved",
                        group, e.actorId(), TargetType.WORKSPACE);
            } else {
                draft = draft(NotificationType.JOIN_REQUEST, "Your request to join " + group.getName() + " was declined",
                        group, e.actorId(), TargetType.GROUP);
            }
            notifications.emit(draft, List.of(e.userId()));
        }));
    }

    private void group(String groupId, Consumer<Group> then) {
        groups.findById(groupId).ifPresent(then);
    }

    private List<String> others(Group group, String userId) {
        return members.findUserIds(group.getId()).stream().filter(id -> !id.equals(userId)).toList();
    }

    private String name(String userId) {
        return users.findById(userId).map(user -> user.isDeleted() ? "Someone" : user.getName()).orElse("Someone");
    }

    private static Draft draft(NotificationType type, String title, Group group, String actorId, TargetType target) {
        return new Draft(type, title, group.getId(), group.getName(), actorId, target, group.getId());
    }
}
