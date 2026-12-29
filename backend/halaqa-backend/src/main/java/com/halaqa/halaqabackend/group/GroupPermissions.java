package com.halaqa.halaqabackend.group;

import com.halaqa.halaqabackend.group.entity.GroupRole;

import java.util.EnumSet;
import java.util.Set;

// The same table as the frontend's utils/groupPermissions.js (§2.3). The UI hides controls;
// this is what actually refuses the call (§1.8).
public final class GroupPermissions {

    public enum Action {
        DELETE_GROUP, TRANSFER_OWNERSHIP, CHANGE_MEMBERSHIP_TYPE, PROMOTE_TO_LEADER, DEMOTE_LEADER, REMOVE_LEADER,
        EDIT_DETAILS, MANAGE_JOIN_REQUESTS, REMOVE_MEMBER, MANAGE_TASKS, MANAGE_FILES
    }

    private static final Set<Action> OWNER_ONLY = EnumSet.of(
            Action.DELETE_GROUP, Action.TRANSFER_OWNERSHIP, Action.CHANGE_MEMBERSHIP_TYPE,
            Action.PROMOTE_TO_LEADER, Action.DEMOTE_LEADER, Action.REMOVE_LEADER);

    private static final Set<Action> LEADER_AND_UP = EnumSet.of(
            Action.EDIT_DETAILS, Action.MANAGE_JOIN_REQUESTS, Action.REMOVE_MEMBER, Action.MANAGE_TASKS, Action.MANAGE_FILES);

    private GroupPermissions() {
    }

    public static boolean can(GroupRole role, Action action) {
        if (role == GroupRole.OWNER) {
            return OWNER_ONLY.contains(action) || LEADER_AND_UP.contains(action);
        }
        if (role == GroupRole.LEADER) {
            return LEADER_AND_UP.contains(action);
        }
        return false;
    }

    public static boolean isLeader(GroupRole role) {
        return role == GroupRole.OWNER || role == GroupRole.LEADER;
    }
}
