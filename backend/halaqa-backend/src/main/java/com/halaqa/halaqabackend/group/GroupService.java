package com.halaqa.halaqabackend.group;

import java.util.Set;
import com.halaqa.halaqabackend.common.dto.PageResponse;
import com.halaqa.halaqabackend.common.exception.BadRequestException;
import com.halaqa.halaqabackend.common.exception.ConflictException;
import com.halaqa.halaqabackend.common.exception.NotFoundException;
import com.halaqa.halaqabackend.common.json.JsonFields;
import com.halaqa.halaqabackend.group.dto.CreateGroupRequest;
import com.halaqa.halaqabackend.group.dto.GroupResponse;
import com.halaqa.halaqabackend.group.dto.GroupUpdateResponse;
import com.halaqa.halaqabackend.group.dto.IdResponse;
import com.halaqa.halaqabackend.group.dto.LeaveResponse;
import com.halaqa.halaqabackend.group.dto.TransferResponse;
import com.halaqa.halaqabackend.group.entity.Accent;
import com.halaqa.halaqabackend.group.entity.Group;
import com.halaqa.halaqabackend.group.entity.GroupCategory;
import com.halaqa.halaqabackend.group.entity.GroupMember;
import com.halaqa.halaqabackend.group.entity.GroupMemberId;
import com.halaqa.halaqabackend.group.entity.GroupRole;
import com.halaqa.halaqabackend.group.entity.GroupType;
import com.halaqa.halaqabackend.group.entity.JoinRequest;
import com.halaqa.halaqabackend.group.entity.MembershipType;
import com.halaqa.halaqabackend.group.event.GroupEvents;
import com.halaqa.halaqabackend.group.repository.GroupMemberRepository;
import com.halaqa.halaqabackend.group.repository.GroupRepository;
import com.halaqa.halaqabackend.group.repository.GroupSearch;
import com.halaqa.halaqabackend.group.repository.JoinRequestRepository;
import com.halaqa.halaqabackend.message.SystemMessages;
import com.halaqa.halaqabackend.user.entity.User;
import com.halaqa.halaqabackend.user.repository.UserRepository;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.JsonNode;

import java.time.Clock;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Comparator;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.function.Function;
import java.util.stream.Collectors;
import java.util.stream.Stream;

import static com.halaqa.halaqabackend.group.GroupPermissions.Action.DELETE_GROUP;
import static com.halaqa.halaqabackend.group.GroupPermissions.Action.EDIT_DETAILS;
import static com.halaqa.halaqabackend.group.GroupPermissions.Action.TRANSFER_OWNERSHIP;

@Service
public class GroupService {

    // Same numbers as the frontend's data/limits.js.
    static final int NAME_MIN = 3;
    static final int NAME_MAX = 60;
    static final int COURSE_MAX = 12;
    static final int DESCRIPTION_MAX = 500;
    static final int TAG_MAX = 24;
    static final int TAGS_MAX = 8;
    static final int MEMBERS_MIN = 2;
    static final int MEMBERS_MAX = 50;
    private static final Set<String> STOCK_COVERS = Set.of(
            "/assets/group-algorithms.webp", "/assets/group-capstone.webp", "/assets/group-database.webp",
            "/assets/group-calculus.webp", "/assets/group-intro-prog.webp", "/assets/group-design.webp");
    static final int PAGE_SIZE_DEFAULT = 10;
    static final int PAGE_SIZE_MAX = 30;
    // The first stock cover in the picker (data/groups.js COVER_OPTIONS).
    static final String DEFAULT_COVER = "/assets/group-algorithms.webp";
    // The mock's ACCENT_LIST order: a new group takes the next tint after the user's last one.
    private static final List<Accent> ACCENTS = List.of(Accent.AMBER, Accent.SKY, Accent.VIOLET, Accent.ROSE);

    private final GroupRepository groups;
    private final GroupMemberRepository members;
    private final JoinRequestRepository requests;
    private final GroupSearch search;
    private final UserRepository users;
    private final GroupAccess access;
    private final Roster roster;
    private final GroupViews views;
    private final SystemMessages system;
    private final ApplicationEventPublisher events;
    private final Clock clock;

    public GroupService(GroupRepository groups, GroupMemberRepository members, JoinRequestRepository requests,
                        GroupSearch search, UserRepository users, GroupAccess access, Roster roster,
                        GroupViews views, SystemMessages system, ApplicationEventPublisher events, Clock clock) {
        this.groups = groups;
        this.members = members;
        this.requests = requests;
        this.search = search;
        this.users = users;
        this.access = access;
        this.roster = roster;
        this.views = views;
        this.system = system;
        this.events = events;
        this.clock = clock;
    }

    @Transactional(readOnly = true)
    public GroupResponse one(String userId, String groupId) {
        return views.group(userId, access.group(groupId));
    }

    @Transactional(readOnly = true)
    public List<GroupResponse> mine(String userId, String sort, String dir) {
        List<Group> joined = members.findAllForUser(userId).stream().map(GroupMember::getGroup).toList();
        List<GroupResponse> list = views.groups(userId, joined);
        Comparator<GroupResponse> order = switch (sort == null ? "recent" : sort) {
            case "recent" -> Comparator.comparing(GroupResponse::lastActiveAt);
            case "name" -> Comparator.comparing(g -> g.name().toLowerCase(Locale.ROOT));
            case "members" -> Comparator.comparingLong(GroupResponse::members);
            default -> throw new BadRequestException("Sort by recent, name or members.", "sort");
        };
        boolean ascending = ascending(dir, "name".equals(sort));
        return list.stream()
                .sorted((ascending ? order : order.reversed()).thenComparing(GroupResponse::id))
                .toList();
    }

    @Transactional(readOnly = true)
    public PageResponse<GroupResponse> explore(String userId, String text, String category, String type,
                                               String access, String sort, String dir, Integer page, Integer size) {
        GroupSearch.Filter filter = new GroupSearch.Filter(
                text == null ? "" : text.trim(),
                category == null ? null : label(GroupCategory::of, category, "category").label(),
                type == null ? null : label(GroupType::of, type, "type").label(),
                access == null ? null : label(MembershipType::of, access, "access").label());
        GroupSearch.Sort order = switch (sort == null ? "relevant" : sort) {
            case "relevant" -> GroupSearch.Sort.RELEVANT;
            case "active" -> GroupSearch.Sort.ACTIVE;
            case "name" -> GroupSearch.Sort.NAME;
            case "members" -> GroupSearch.Sort.MEMBERS;
            case "newest" -> GroupSearch.Sort.NEWEST;
            default -> throw new BadRequestException("Sort by relevant, active, name, members or newest.", "sort");
        };
        int pageSize = Math.clamp(size == null ? PAGE_SIZE_DEFAULT : size, 1, PAGE_SIZE_MAX);
        int pageNumber = Math.max(0, page == null ? 0 : page);

        GroupSearch.Result found = search.find(filter, order, ascending(dir, "name".equals(sort)), pageNumber, pageSize);
        Map<String, Group> byId = groups.findAllById(found.ids()).stream()
                .collect(Collectors.toMap(Group::getId, Function.identity()));
        List<Group> ordered = found.ids().stream().map(byId::get).toList();
        return new PageResponse<>(views.groups(userId, ordered), found.page(), pageSize, found.total());
    }

    @Transactional
    public GroupResponse create(String userId, CreateGroupRequest request) {
        User owner = user(userId);
        String name = name(request.name());
        if (members.leadsGroupNamed(userId, name)) {
            throw new BadRequestException("You already lead a group with this name", "name");
        }
        Group group = new Group();
        group.setName(name);
        group.setCourse(course(request.course()));
        group.setCategory(required(GroupCategory::of, request.category(), "category", "Pick a category"));
        group.setType(required(GroupType::of, request.type(), "type", "Pick a group type"));
        group.setMembershipType(required(MembershipType::of, request.membershipType(), "membershipType",
                "Pick how people join"));
        group.setMaxMembers(maxMembers(request.maxMembers(), 0));
        group.setDescription(description(request.description()));
        List<String> tags = tags(request.tags());
        group.setTags(tags.isEmpty() ? defaultTags(group) : tags);
        group.setCover(cover(request.cover()));
        group.setAccent(ACCENTS.get((int) (members.countGroupsOf(userId) % ACCENTS.size())));
        group.setLastActiveAt(clock.instant());
        groups.saveAndFlush(group);
        roster.add(group, owner, GroupRole.OWNER);
        return views.group(userId, group);
    }

    // Partial merge like PATCH /me: only the keys sent change.
    @Transactional
    public GroupUpdateResponse update(String userId, String groupId, JsonNode body) {
        Group group = access.lockedGroup(groupId);
        GroupMember me = access.allowed(groupId, userId, EDIT_DETAILS);
        List<Object> before = notableFields(group);
        for (Map.Entry<String, JsonNode> entry : JsonFields.object(body).properties()) {
            String key = entry.getKey();
            JsonNode value = entry.getValue();
            switch (key) {
                case "name" -> group.setName(name(JsonFields.text(value, key)));
                case "course" -> group.setCourse(course(JsonFields.text(value, key)));
                case "category" -> group.setCategory(required(GroupCategory::of, JsonFields.text(value, key), key,
                        "Pick a category"));
                case "type" -> group.setType(required(GroupType::of, JsonFields.text(value, key), key,
                        "Pick a group type"));
                case "membershipType" -> {
                    MembershipType type = required(MembershipType::of, JsonFields.text(value, key), key,
                            "Pick how people join");
                    if (type != group.getMembershipType()) {
                        access.require(me, GroupPermissions.Action.CHANGE_MEMBERSHIP_TYPE);
                        group.setMembershipType(type);
                    }
                }
                case "maxMembers" -> group.setMaxMembers(maxMembers(number(value), roster.count(group)));
                case "description" -> group.setDescription(description(JsonFields.text(value, key)));
                case "tags" -> group.setTags(value.isNull() ? new ArrayList<>() : tags(JsonFields.strings(value, key)));
                case "cover" -> group.setCover(cover(JsonFields.text(value, key)));
                default -> throw new BadRequestException("This field cannot be changed here.", key);
            }
        }
        List<JoinRequest> admitted = group.getMembershipType() == MembershipType.OPEN_TO_JOIN
                ? roster.admitWaiting(group, userId)
                : List.of();
        long stillPending = requests.findQueue(groupId).size();
        events.publishEvent(new GroupEvents.GroupUpdated(groupId, userId, !before.equals(notableFields(group))));
        return new GroupUpdateResponse(views.group(userId, group), views.requests(userId, admitted), stillPending);
    }

    private static List<Object> notableFields(Group group) {
        return Arrays.asList(group.getName(), group.getDescription(), group.getMembershipType(), group.getCover());
    }

    @Transactional
    public IdResponse delete(String userId, String groupId) {
        Group group = access.lockedGroup(groupId);
        access.allowed(groupId, userId, DELETE_GROUP);
        remove(group, userId);
        return new IdResponse(groupId);
    }

    @Transactional
    public GroupResponse join(String userId, String groupId) {
        Group group = access.lockedGroup(groupId);
        if (!members.existsById(new GroupMemberId(groupId, userId))) {
            if (group.getMembershipType() != MembershipType.OPEN_TO_JOIN) {
                throw new ConflictException("This group needs a request to join.", "membershipType");
            }
            roster.requireSeat(group, "");
            roster.add(group, user(userId), GroupRole.MEMBER);
        }
        return views.group(userId, group);
    }

    @Transactional
    public LeaveResponse leave(String userId, String groupId) {
        Group group = access.lockedGroup(groupId);
        GroupMember me = access.member(groupId, userId);
        if (roster.count(group) == 1) {
            remove(group, userId);
            return new LeaveResponse(groupId, null, true);
        }
        if (me.getRole() == GroupRole.OWNER) {
            throw new ConflictException("Transfer ownership to another member before you leave.", "role");
        }
        members.delete(me);
        system.left(group, me.getUser().getName());
        events.publishEvent(new GroupEvents.MemberLeft(groupId, userId));
        return new LeaveResponse(groupId, null, false);
    }

    @Transactional
    public TransferResponse transferOwnership(String userId, String groupId, String targetId) {
        Group group = access.lockedGroup(groupId);
        GroupMember from = access.allowed(groupId, userId, TRANSFER_OWNERSHIP);
        if (targetId == null || targetId.isBlank()) {
            throw new BadRequestException("Pick the member who becomes the owner.", "userId");
        }
        if (targetId.equals(userId)) {
            throw new BadRequestException("You already own this group.", "userId");
        }
        GroupMember to = members.findById(new GroupMemberId(groupId, targetId))
                .orElseThrow(() -> new BadRequestException("Pick a current member of the group.", "userId"));
        // One OWNER per group is a unique index, so the old owner steps down before the new one steps up.
        from.setRole(GroupRole.LEADER);
        members.flush();
        to.setRole(GroupRole.OWNER);
        members.flush();
        system.newOwner(group, to.getUser().getName());
        events.publishEvent(new GroupEvents.RoleChanged(groupId, userId, userId, GroupRole.LEADER));
        events.publishEvent(new GroupEvents.RoleChanged(groupId, targetId, userId, GroupRole.OWNER));
        return new TransferResponse(views.member(userId, from), views.member(userId, to));
    }

    private void remove(Group group, String actorId) {
        List<String> former = members.findUserIds(group.getId());
        groups.delete(group);
        groups.flush();
        events.publishEvent(new GroupEvents.GroupDeleted(group.getId(), group.getName(), former, actorId));
    }

    private User user(String userId) {
        return users.findById(userId)
                .filter(u -> !u.isDeleted())
                .orElseThrow(() -> new NotFoundException("User not found."));
    }

    private static boolean ascending(String dir, boolean ascendingByDefault) {
        if (dir == null) {
            return ascendingByDefault;
        }
        return switch (dir) {
            case "asc" -> true;
            case "desc" -> false;
            default -> throw new BadRequestException("Direction is asc or desc.", "dir");
        };
    }

    static String name(String raw) {
        String name = raw == null ? "" : raw.trim();
        if (name.isEmpty()) {
            throw new BadRequestException("Group name is required", "name");
        }
        if (name.length() < NAME_MIN) {
            throw new BadRequestException("Group name must be at least " + NAME_MIN + " characters", "name");
        }
        if (name.length() > NAME_MAX) {
            throw new BadRequestException("Group name must be " + NAME_MAX + " characters or fewer", "name");
        }
        return name;
    }

    static String course(String raw) {
        String course = raw == null ? "" : raw.trim().toUpperCase(Locale.ROOT);
        if (course.length() > COURSE_MAX) {
            throw new BadRequestException("Course code must be " + COURSE_MAX + " characters or fewer", "course");
        }
        return course;
    }

    static String description(String raw) {
        String description = raw == null ? "" : raw.trim();
        if (description.length() > DESCRIPTION_MAX) {
            throw new BadRequestException("Description must be " + DESCRIPTION_MAX + " characters or fewer",
                    "description");
        }
        return description;
    }

    static List<String> tags(List<String> raw) {
        if (raw == null) {
            return new ArrayList<>();
        }
        List<String> tags = raw.stream().filter(t -> t != null).map(String::trim).filter(t -> !t.isEmpty())
                .distinct().toList();
        if (tags.size() > TAGS_MAX) {
            throw new BadRequestException("At most " + TAGS_MAX + " tags.", "tags");
        }
        if (tags.stream().anyMatch(t -> t.length() > TAG_MAX)) {
            throw new BadRequestException("Each tag must be " + TAG_MAX + " characters or fewer", "tags");
        }
        return new ArrayList<>(tags);
    }

    static String cover(String raw) {
        String cover = raw == null ? "" : raw.trim();
        if (!cover.isEmpty() && !STOCK_COVERS.contains(cover)) {
            throw new BadRequestException("Pick one of the covers.", "cover");
        }
        return cover.isEmpty() ? DEFAULT_COVER : cover;
    }

    static int maxMembers(Integer value, long currentCount) {
        if (value == null || value < MEMBERS_MIN || value > MEMBERS_MAX) {
            throw new BadRequestException("Max members must be between " + MEMBERS_MIN + " and " + MEMBERS_MAX,
                    "maxMembers");
        }
        if (value < currentCount) {
            throw new BadRequestException("This group already has " + currentCount
                    + (currentCount == 1 ? " member" : " members")
                    + ". Remove someone first, or set the size to " + currentCount + " or higher.", "maxMembers");
        }
        return value;
    }

    // The form may send the number as text ("12"), as the mock's Number(...) accepts.
    private static Integer number(JsonNode value) {
        if (value.isIntegralNumber()) {
            return value.intValue();
        }
        if (value.isString() && value.stringValue().trim().matches("\\d{1,3}")) {
            return Integer.parseInt(value.stringValue().trim());
        }
        return null;
    }

    private static List<String> defaultTags(Group group) {
        return Stream.of(group.getCategory().label(), group.getType().label(), group.getCourse())
                .filter(t -> !t.isEmpty())
                .collect(Collectors.toCollection(ArrayList::new));
    }

    private static <E> E required(Function<String, E> parse, String value, String field, String missing) {
        if (value == null || value.isBlank()) {
            throw new BadRequestException(missing, field);
        }
        return label(parse, value, field);
    }

    private static <E> E label(Function<String, E> parse, String value, String field) {
        try {
            return parse.apply(value);
        } catch (IllegalArgumentException e) {
            throw new BadRequestException("Unknown value: " + value, field);
        }
    }
}
