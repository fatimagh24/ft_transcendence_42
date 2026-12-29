package com.halaqa.halaqabackend.group;

import com.halaqa.halaqabackend.common.exception.ConflictException;
import com.halaqa.halaqabackend.common.exception.NotFoundException;
import com.halaqa.halaqabackend.group.dto.ApproveResponse;
import com.halaqa.halaqabackend.group.dto.JoinRequestResponse;
import com.halaqa.halaqabackend.group.dto.RejectResponse;
import com.halaqa.halaqabackend.group.dto.SeatInfo;
import com.halaqa.halaqabackend.group.entity.Group;
import com.halaqa.halaqabackend.group.entity.GroupMemberId;
import com.halaqa.halaqabackend.group.entity.GroupRole;
import com.halaqa.halaqabackend.group.entity.JoinRequest;
import com.halaqa.halaqabackend.group.entity.MembershipType;
import com.halaqa.halaqabackend.group.event.GroupEvents;
import com.halaqa.halaqabackend.group.repository.GroupMemberRepository;
import com.halaqa.halaqabackend.group.repository.JoinRequestRepository;
import com.halaqa.halaqabackend.user.entity.User;
import com.halaqa.halaqabackend.user.repository.UserRepository;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;

import static com.halaqa.halaqabackend.group.GroupPermissions.Action.MANAGE_JOIN_REQUESTS;

@Service
public class JoinRequestService {

    private final GroupAccess access;
    private final Roster roster;
    private final GroupMemberRepository members;
    private final JoinRequestRepository requests;
    private final UserRepository users;
    private final GroupViews views;
    private final ApplicationEventPublisher events;

    public JoinRequestService(GroupAccess access, Roster roster, GroupMemberRepository members,
                              JoinRequestRepository requests, UserRepository users, GroupViews views,
                              ApplicationEventPublisher events) {
        this.access = access;
        this.roster = roster;
        this.members = members;
        this.requests = requests;
        this.users = users;
        this.views = views;
        this.events = events;
    }

    @Transactional(readOnly = true)
    public List<JoinRequestResponse> list(String userId, String groupId) {
        access.allowed(groupId, userId, MANAGE_JOIN_REQUESTS);
        return views.requests(userId, requests.findQueue(groupId));
    }

    // Idempotent per user: asking twice answers the first request.
    @Transactional
    public JoinRequestResponse request(String userId, String groupId) {
        Group group = access.lockedGroup(groupId);
        if (members.existsById(new GroupMemberId(groupId, userId))) {
            throw new ConflictException("You are already a member of this group.");
        }
        JoinRequest request = requests.findFor(groupId, userId).orElse(null);
        if (request == null) {
            if (group.getMembershipType() == MembershipType.OPEN_TO_JOIN) {
                throw new ConflictException("This group is open — join it directly.", "membershipType");
            }
            roster.requireSeat(group, "");
            request = new JoinRequest();
            request.setGroup(group);
            request.setUser(user(userId));
            requests.saveAndFlush(request);
            events.publishEvent(new GroupEvents.JoinRequested(groupId, request.getId(), userId));
        }
        return views.requests(userId, List.of(request)).getFirst();
    }

    @Transactional
    public ApproveResponse approve(String userId, String groupId, String requestId) {
        Group group = access.lockedGroup(groupId);
        access.allowed(groupId, userId, MANAGE_JOIN_REQUESTS);
        JoinRequest request = find(groupId, requestId);
        String requesterId = request.getUser().getId();
        if (!members.existsById(new GroupMemberId(groupId, requesterId))) {
            // Full: the request stays pending (§5.4).
            roster.requireSeat(group, " Remove a member, or raise the group size in settings, before approving.");
            roster.add(group, request.getUser(), GroupRole.MEMBER);
        }
        requests.deleteFor(groupId, requesterId);
        events.publishEvent(new GroupEvents.JoinRequestDecided(groupId, requesterId, true, false, userId));
        return new ApproveResponse(requestId, true, SeatInfo.of(group.getMaxMembers(), roster.count(group)));
    }

    @Transactional
    public RejectResponse reject(String userId, String groupId, String requestId) {
        access.allowed(groupId, userId, MANAGE_JOIN_REQUESTS);
        JoinRequest request = find(groupId, requestId);
        requests.delete(request);
        events.publishEvent(new GroupEvents.JoinRequestDecided(groupId, request.getUser().getId(), false, false, userId));
        return new RejectResponse(requestId, true);
    }

    private JoinRequest find(String groupId, String requestId) {
        return requests.findById(requestId)
                .filter(r -> r.getGroup().getId().equals(groupId))
                .orElseThrow(() -> new NotFoundException("Join request not found.", "id"));
    }

    private User user(String userId) {
        return users.findById(userId)
                .filter(u -> !u.isDeleted())
                .orElseThrow(() -> new NotFoundException("User not found."));
    }
}
