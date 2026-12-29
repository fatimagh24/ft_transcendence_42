package com.halaqa.halaqabackend.group;

import com.halaqa.halaqabackend.common.exception.ConflictException;
import com.halaqa.halaqabackend.group.entity.Group;
import com.halaqa.halaqabackend.group.entity.GroupMember;
import com.halaqa.halaqabackend.group.entity.GroupMemberId;
import com.halaqa.halaqabackend.group.entity.GroupRole;
import com.halaqa.halaqabackend.group.entity.JoinRequest;
import com.halaqa.halaqabackend.group.event.GroupEvents;
import com.halaqa.halaqabackend.group.repository.GroupMemberRepository;
import com.halaqa.halaqabackend.group.repository.JoinRequestRepository;
import com.halaqa.halaqabackend.message.SystemMessages;
import com.halaqa.halaqabackend.user.entity.User;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.stereotype.Component;

import java.util.ArrayList;
import java.util.List;

// Every way into a group (open join, approval, a group opening up) goes through here, on a group
// row the caller already holds FOR UPDATE, so the seat count it reads cannot change underneath it.
@Component
public class Roster {

    private final GroupMemberRepository members;
    private final JoinRequestRepository requests;
    private final SystemMessages system;
    private final ApplicationEventPublisher events;

    public Roster(GroupMemberRepository members, JoinRequestRepository requests, SystemMessages system,
                  ApplicationEventPublisher events) {
        this.members = members;
        this.requests = requests;
        this.system = system;
        this.events = events;
    }

    public long count(Group group) {
        return members.countMembers(group.getId());
    }

    public void requireSeat(Group group, String advice) {
        long taken = count(group);
        if (taken >= group.getMaxMembers()) {
            throw new ConflictException("This group is full — " + taken + " of " + group.getMaxMembers()
                    + " seats taken." + advice, "capacity");
        }
    }

    public GroupMember add(Group group, User user, GroupRole role) {
        GroupMember member = new GroupMember();
        member.setId(new GroupMemberId(group.getId(), user.getId()));
        member.setGroup(group);
        member.setUser(user);
        member.setRole(role);
        members.save(member);
        requests.deleteFor(group.getId(), user.getId());
        if (role != GroupRole.OWNER) {
            system.joined(group, user.getName());
            events.publishEvent(new GroupEvents.MemberJoined(group.getId(), user.getId()));
        }
        return member;
    }

    // A group switched to "Open to Join": everyone waiting gets in, oldest request first, until it is
    // full. The rest stay pending, they are not rejected.
    public List<JoinRequest> admitWaiting(Group group, String actorId) {
        List<JoinRequest> admitted = new ArrayList<>();
        long taken = count(group);
        for (JoinRequest request : requests.findQueue(group.getId())) {
            if (members.existsById(new GroupMemberId(group.getId(), request.getUser().getId()))) {
                requests.delete(request);
                continue;
            }
            if (taken >= group.getMaxMembers()) {
                break;
            }
            add(group, request.getUser(), GroupRole.MEMBER);
            taken++;
            admitted.add(request);
            events.publishEvent(new GroupEvents.JoinRequestDecided(group.getId(), request.getUser().getId(),
                    true, true, actorId));
        }
        return admitted;
    }
}
