package com.halaqa.halaqabackend.group.event;

import com.halaqa.halaqabackend.group.entity.GroupRole;

import java.util.List;

// Group changes consumed after commit.
public final class GroupEvents {

    private GroupEvents() {
    }

    public record MemberJoined(String groupId, String userId) {
    }

    public record MemberLeft(String groupId, String userId) {
    }

    public record MemberRemoved(String groupId, String userId, String actorId) {
    }

    public record RoleChanged(String groupId, String userId, String actorId, GroupRole role) {
    }

    // notable: name, description, access type or cover changed, the edits members are told about (§10.3).
    public record GroupUpdated(String groupId, String actorId, boolean notable) {
    }

    public record GroupDeleted(String groupId, String groupName, List<String> formerMemberIds, String actorId) {
    }

    public record JoinRequested(String groupId, String requestId, String userId) {
    }

    // admitted: let in because the group opened up (§10.3 "admitted when a seat opened")
    public record JoinRequestDecided(String groupId, String userId, boolean approved, boolean admitted, String actorId) {
    }
}
