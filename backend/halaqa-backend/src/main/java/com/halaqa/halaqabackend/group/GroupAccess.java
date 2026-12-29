package com.halaqa.halaqabackend.group;

import com.halaqa.halaqabackend.common.exception.ForbiddenException;
import com.halaqa.halaqabackend.common.exception.NotFoundException;
import com.halaqa.halaqabackend.group.entity.Group;
import com.halaqa.halaqabackend.group.entity.GroupMember;
import com.halaqa.halaqabackend.group.entity.GroupMemberId;
import com.halaqa.halaqabackend.group.repository.GroupMemberRepository;
import com.halaqa.halaqabackend.group.repository.GroupRepository;
import org.springframework.stereotype.Component;

// The one place that answers "may this user touch this group?". 404 first (no such group),
// then 403 (D-23: never joined, left, or only requested).
@Component
public class GroupAccess {

    private final GroupRepository groups;
    private final GroupMemberRepository members;

    public GroupAccess(GroupRepository groups, GroupMemberRepository members) {
        this.groups = groups;
        this.members = members;
    }

    public Group group(String groupId) {
        return groups.findById(groupId).orElseThrow(GroupAccess::groupNotFound);
    }

    public Group lockedGroup(String groupId) {
        return groups.lockById(groupId).orElseThrow(GroupAccess::groupNotFound);
    }

    public GroupMember member(String groupId, String userId) {
        group(groupId);
        return members.findById(new GroupMemberId(groupId, userId))
                .orElseThrow(() -> new ForbiddenException("Only members of this group can do that."));
    }

    public GroupMember allowed(String groupId, String userId, GroupPermissions.Action action) {
        return require(member(groupId, userId), action);
    }

    public GroupMember require(GroupMember member, GroupPermissions.Action action) {
        if (!GroupPermissions.can(member.getRole(), action)) {
            throw new ForbiddenException(denied(action), field(action));
        }
        return member;
    }

    public static NotFoundException groupNotFound() {
        return new NotFoundException("Group not found.", "id");
    }

    private static String denied(GroupPermissions.Action action) {
        return switch (action) {
            case DELETE_GROUP, TRANSFER_OWNERSHIP, CHANGE_MEMBERSHIP_TYPE, PROMOTE_TO_LEADER, DEMOTE_LEADER, REMOVE_LEADER ->
                    "Only the group owner can do that.";
            default -> "Only the owner and leaders can do that.";
        };
    }

    private static String field(GroupPermissions.Action action) {
        return switch (action) {
            case CHANGE_MEMBERSHIP_TYPE -> "membershipType";
            case PROMOTE_TO_LEADER, DEMOTE_LEADER, REMOVE_LEADER -> "role";
            default -> null;
        };
    }
}
