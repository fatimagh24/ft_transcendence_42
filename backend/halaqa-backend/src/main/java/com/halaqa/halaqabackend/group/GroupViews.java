package com.halaqa.halaqabackend.group;

import com.halaqa.halaqabackend.common.dto.Person;
import com.halaqa.halaqabackend.connection.ConnectionLookup;
import com.halaqa.halaqabackend.connection.dto.ConnectionState;
import com.halaqa.halaqabackend.group.dto.GroupResponse;
import com.halaqa.halaqabackend.group.dto.JoinRequestResponse;
import com.halaqa.halaqabackend.group.dto.MemberResponse;
import com.halaqa.halaqabackend.group.dto.Membership;
import com.halaqa.halaqabackend.group.entity.Group;
import com.halaqa.halaqabackend.group.entity.GroupMember;
import com.halaqa.halaqabackend.group.entity.GroupRole;
import com.halaqa.halaqabackend.group.entity.JoinRequest;
import com.halaqa.halaqabackend.group.repository.GroupCount;
import com.halaqa.halaqabackend.group.repository.GroupMemberRepository;
import com.halaqa.halaqabackend.group.repository.JoinRequestRepository;
import com.halaqa.halaqabackend.user.PersonFactory;
import com.halaqa.halaqabackend.user.PresenceService;
import com.halaqa.halaqabackend.user.UserViews;
import org.springframework.stereotype.Component;

import java.util.Arrays;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;

// Builds §5.1 groups for a whole page in five queries, whatever its size (no N+1).
@Component
public class GroupViews {

    private final GroupMemberRepository members;
    private final JoinRequestRepository requests;
    private final PresenceService presence;
    private final ConnectionLookup connections;

    public GroupViews(GroupMemberRepository members, JoinRequestRepository requests, PresenceService presence,
                      ConnectionLookup connections) {
        this.members = members;
        this.requests = requests;
        this.presence = presence;
        this.connections = connections;
    }

    public GroupResponse group(String viewerId, Group group) {
        return groups(viewerId, List.of(group)).getFirst();
    }

    public List<GroupResponse> groups(String viewerId, List<Group> groups) {
        if (groups.isEmpty()) {
            return List.of();
        }
        List<String> ids = groups.stream().map(Group::getId).toList();
        Map<String, Long> counts = counts(members.countByGroups(ids));
        Map<String, Long> pending = counts(requests.countByGroups(ids));
        Map<String, Person> owners = members.findWithRole(ids, GroupRole.OWNER).stream()
                .collect(Collectors.toMap(m -> m.getId().getGroupId(), m -> PersonFactory.from(m.getUser())));
        Map<String, GroupRole> roles = members.findForUser(viewerId, ids).stream()
                .collect(Collectors.toMap(m -> m.getId().getGroupId(), GroupMember::getRole));
        Set<String> requested = new HashSet<>(requests.findGroupIdsRequestedBy(viewerId, ids));

        return groups.stream().map(g -> {
            GroupRole role = roles.get(g.getId());
            Membership membership = role == null ? Membership.NONE : new Membership(role, true);
            long pendingCount = GroupPermissions.isLeader(role) ? pending.getOrDefault(g.getId(), 0L) : 0;
            return new GroupResponse(
                    g.getId(), g.getName(), g.getCourse(), g.getCategory(), g.getType(), g.getMembershipType(),
                    counts.getOrDefault(g.getId(), 0L), g.getMaxMembers(), membership,
                    owners.get(g.getId()),
                    g.getDescription(), g.getTags(), g.getCover(), initials(g), g.getAccent(),
                    pendingCount, requested.contains(g.getId()),
                    g.getCreatedAt(), g.getLastActiveAt());
        }).toList();
    }

    public List<MemberResponse> members(String viewerId, List<GroupMember> roster) {
        Map<String, ConnectionState> states = connections.among(viewerId,
                roster.stream().map(m -> m.getUser().getId()).toList());
        return roster.stream()
                .map(m -> member(m, states.getOrDefault(m.getUser().getId(), ConnectionState.NONE)))
                .toList();
    }

    public MemberResponse member(String viewerId, GroupMember member) {
        return members(viewerId, List.of(member)).getFirst();
    }

    public List<JoinRequestResponse> requests(String viewerId, List<JoinRequest> queue) {
        Map<String, ConnectionState> states = connections.among(viewerId,
                queue.stream().map(r -> r.getUser().getId()).toList());
        return queue.stream()
                .map(r -> new JoinRequestResponse(r.getId(), r.getGroup().getId(), PersonFactory.from(r.getUser()),
                        UserViews.text(r.getUser().getTagline()), r.getRequestedAt(),
                        states.getOrDefault(r.getUser().getId(), ConnectionState.NONE)))
                .toList();
    }

    // Same rule as the mock's createGroup: the course code, else the first letters of the name.
    static String initials(Group group) {
        String source = group.getCourse().isEmpty()
                ? Arrays.stream(group.getName().trim().split("\\s+"))
                        .filter(w -> !w.isEmpty())
                        .map(w -> w.substring(0, 1))
                        .collect(Collectors.joining())
                : group.getCourse();
        String letters = source.replaceAll("[^A-Za-z0-9]", "");
        return letters.isEmpty() ? "GP" : letters.substring(0, Math.min(2, letters.length())).toUpperCase(Locale.ROOT);
    }

    private MemberResponse member(GroupMember m, ConnectionState connection) {
        return new MemberResponse(PersonFactory.from(m.getUser()), m.getRole(), m.getJoinedAt(),
                presence.visible(m.getUser()), connection);
    }

    private static Map<String, Long> counts(List<GroupCount> rows) {
        return rows.stream().collect(Collectors.toMap(GroupCount::groupId, GroupCount::count, Long::sum));
    }
}
