package com.halaqa.halaqabackend.group;

import com.halaqa.halaqabackend.common.exception.BadRequestException;
import com.halaqa.halaqabackend.common.exception.ForbiddenException;
import com.halaqa.halaqabackend.common.exception.NotFoundException;
import com.halaqa.halaqabackend.group.dto.IdResponse;
import com.halaqa.halaqabackend.group.dto.MemberResponse;
import com.halaqa.halaqabackend.group.entity.Group;
import com.halaqa.halaqabackend.group.entity.GroupMember;
import com.halaqa.halaqabackend.group.entity.GroupMemberId;
import com.halaqa.halaqabackend.group.entity.GroupRole;
import com.halaqa.halaqabackend.group.event.GroupEvents;
import com.halaqa.halaqabackend.group.repository.GroupMemberRepository;
import com.halaqa.halaqabackend.message.SystemMessages;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;

import static com.halaqa.halaqabackend.group.GroupPermissions.Action.DEMOTE_LEADER;
import static com.halaqa.halaqabackend.group.GroupPermissions.Action.PROMOTE_TO_LEADER;
import static com.halaqa.halaqabackend.group.GroupPermissions.Action.REMOVE_LEADER;
import static com.halaqa.halaqabackend.group.GroupPermissions.Action.REMOVE_MEMBER;

@Service
public class MemberService {

    private final GroupAccess access;
    private final GroupMemberRepository members;
    private final GroupViews views;
    private final SystemMessages system;
    private final ApplicationEventPublisher events;

    public MemberService(GroupAccess access, GroupMemberRepository members, GroupViews views, SystemMessages system,
                         ApplicationEventPublisher events) {
        this.access = access;
        this.members = members;
        this.views = views;
        this.system = system;
        this.events = events;
    }

    @Transactional(readOnly = true)
    public List<MemberResponse> list(String userId, String groupId) {
        access.member(groupId, userId);
        return views.members(userId, members.findRoster(groupId));
    }

    @Transactional
    public IdResponse remove(String userId, String groupId, String targetId) {
        GroupMember me = access.member(groupId, userId);
        GroupMember target = target(groupId, targetId);
        protectOwner(target);
        access.require(me, target.getRole() == GroupRole.LEADER ? REMOVE_LEADER : REMOVE_MEMBER);
        Group group = target.getGroup();
        members.delete(target);
        system.removed(group, target.getUser().getName());
        events.publishEvent(new GroupEvents.MemberRemoved(groupId, targetId, userId));
        return new IdResponse(targetId);
    }

    @Transactional
    public MemberResponse changeRole(String userId, String groupId, String targetId, String rawRole) {
        GroupMember me = access.member(groupId, userId);
        GroupRole role = role(rawRole);
        access.require(me, role == GroupRole.LEADER ? PROMOTE_TO_LEADER : DEMOTE_LEADER);
        GroupMember target = target(groupId, targetId);
        protectOwner(target);
        if (target.getRole() != role) {
            target.setRole(role);
            events.publishEvent(new GroupEvents.RoleChanged(groupId, targetId, userId, role));
        }
        return views.member(userId, target);
    }

    private GroupMember target(String groupId, String targetId) {
        return members.findById(new GroupMemberId(groupId, targetId))
                .orElseThrow(() -> new NotFoundException("Member not found.", "userId"));
    }

    // §2.3: nobody removes, demotes or kicks the owner, not even a leader.
    private static void protectOwner(GroupMember target) {
        if (target.getRole() == GroupRole.OWNER) {
            throw new ForbiddenException("The owner cannot be removed or demoted. Transfer ownership instead.", "role");
        }
    }

    private static GroupRole role(String raw) {
        if ("OWNER".equals(raw)) {
            throw new ForbiddenException("Ownership changes only through a transfer.", "role");
        }
        if ("LEADER".equals(raw)) {
            return GroupRole.LEADER;
        }
        if ("MEMBER".equals(raw)) {
            return GroupRole.MEMBER;
        }
        throw new BadRequestException("Role must be LEADER or MEMBER.", "role");
    }
}
