package com.halaqa.halaqabackend.gdpr;

import com.halaqa.halaqabackend.auth.RefreshTokenService;
import com.halaqa.halaqabackend.common.exception.NotFoundException;
import com.halaqa.halaqabackend.gdpr.dto.DeletionResponse;
import com.halaqa.halaqabackend.group.GroupAccess;
import com.halaqa.halaqabackend.group.entity.Group;
import com.halaqa.halaqabackend.group.entity.GroupMember;
import com.halaqa.halaqabackend.group.entity.GroupRole;
import com.halaqa.halaqabackend.group.event.GroupEvents;
import com.halaqa.halaqabackend.group.repository.GroupMemberRepository;
import com.halaqa.halaqabackend.group.repository.GroupRepository;
import com.halaqa.halaqabackend.message.SystemMessages;
import com.halaqa.halaqabackend.user.AvatarService;
import com.halaqa.halaqabackend.user.PersonFactory;
import com.halaqa.halaqabackend.user.entity.User;
import com.halaqa.halaqabackend.user.repository.UserRepository;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Clock;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;

// DELETE /api/me (§10.2): a soft delete. Messages and tasks stay and show "Deleted account";
// everything that only served the person is removed.
@Service
public class AccountDeletion {

    // Rows that exist only for this user; every ? is the user's id.
    private static final List<String> PERSONAL_ROWS = List.of(
            "DELETE FROM join_requests WHERE user_id = ?",
            "DELETE FROM connections WHERE user_a_id = ? OR user_b_id = ?",
            "DELETE FROM connection_requests WHERE from_user_id = ? OR to_user_id = ?",
            "DELETE FROM notifications WHERE user_id = ?",
            "DELETE FROM linked_accounts WHERE user_id = ?",
            "DELETE FROM recovery_codes WHERE user_id = ?",
            "DELETE FROM two_factor WHERE user_id = ?",
            "DELETE FROM login_challenges WHERE user_id = ?",
            "DELETE FROM oauth_states WHERE user_id = ?",
            "DELETE FROM user_pins WHERE user_id = ?");

    private final UserRepository users;
    private final GroupRepository groups;
    private final GroupMemberRepository members;
    private final GroupAccess access;
    private final SystemMessages system;
    private final AvatarService avatars;
    private final RefreshTokenService sessions;
    private final JdbcTemplate jdbc;
    private final ApplicationEventPublisher events;
    private final Clock clock;

    public AccountDeletion(UserRepository users, GroupRepository groups, GroupMemberRepository members,
                           GroupAccess access, SystemMessages system, AvatarService avatars,
                           RefreshTokenService sessions, JdbcTemplate jdbc, ApplicationEventPublisher events,
                           Clock clock) {
        this.users = users;
        this.groups = groups;
        this.members = members;
        this.access = access;
        this.system = system;
        this.avatars = avatars;
        this.sessions = sessions;
        this.jdbc = jdbc;
        this.events = events;
        this.clock = clock;
    }

    public record AccountDeleted(String email, String name) {
    }

    @Transactional
    public DeletionResponse delete(String userId) {
        User user = users.findById(userId).filter(u -> !u.isDeleted())
                .orElseThrow(() -> new NotFoundException("User not found."));
        String email = user.getEmail();
        String name = user.getName();

        List<String> deletedGroupIds = new ArrayList<>();
        List<DeletionResponse.Promotion> promoted = new ArrayList<>();
        for (String groupId : members.findGroupIds(userId).stream().sorted().toList()) {
            Group group = access.lockedGroup(groupId);
            GroupMember me = access.member(groupId, userId);
            List<GroupMember> others = members.findOthersByJoinOrder(groupId, userId);
            if (others.isEmpty()) {
                groups.delete(group);
                groups.flush();
                events.publishEvent(new GroupEvents.GroupDeleted(groupId, group.getName(), List.of(userId), userId));
                deletedGroupIds.add(groupId);
                continue;
            }
            members.delete(me);
            members.flush();
            system.left(group, PersonFactory.DELETED_NAME);
            events.publishEvent(new GroupEvents.MemberLeft(groupId, userId));
            if (me.getRole() == GroupRole.OWNER) {
                GroupMember heir = others.stream().filter(m -> m.getRole() == GroupRole.LEADER).findFirst()
                        .orElse(others.getFirst());
                heir.setRole(GroupRole.OWNER);
                members.flush();
                User heirUser = heir.getUser();
                system.newOwner(group, heirUser.getName());
                events.publishEvent(new GroupEvents.RoleChanged(groupId, heirUser.getId(), userId, GroupRole.OWNER));
                promoted.add(new DeletionResponse.Promotion(groupId, PersonFactory.from(heirUser)));
            }
        }

        for (String statement : PERSONAL_ROWS) {
            jdbc.update(statement, Collections.nCopies((int) statement.chars().filter(c -> c == '?').count(), userId)
                    .toArray());
        }
        jdbc.update("DELETE FROM verification_codes WHERE lower(email) = lower(?)", email);

        avatars.remove(userId);
        user.setDeletedAt(clock.instant());
        user.setName(PersonFactory.DELETED_NAME);
        user.setEmail("deleted+" + userId + "@invalid");
        user.setPendingEmail(null);
        user.setPasswordHash(null);
        user.setTagline(null);
        user.setBio(null);
        user.setUniversity(null);
        user.setMajor(null);
        user.setYear(null);
        user.setSkills(new ArrayList<>());
        user.setInterests(new ArrayList<>());
        user.setGoals(new ArrayList<>());
        user.setLinks(new ArrayList<>());
        sessions.endEverySession(user);
        events.publishEvent(new AccountDeleted(email, name));
        return new DeletionResponse(deletedGroupIds, promoted);
    }
}
