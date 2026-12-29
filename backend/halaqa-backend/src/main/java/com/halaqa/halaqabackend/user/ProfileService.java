package com.halaqa.halaqabackend.user;

import com.halaqa.halaqabackend.auth.Inputs;
import com.halaqa.halaqabackend.common.dto.Person;
import com.halaqa.halaqabackend.common.exception.BadRequestException;
import com.halaqa.halaqabackend.common.exception.NotFoundException;
import com.halaqa.halaqabackend.common.json.JsonFields;
import com.halaqa.halaqabackend.connection.ConnectionLookup;
import com.halaqa.halaqabackend.connection.dto.ConnectionState;
import com.halaqa.halaqabackend.connection.dto.ConnectionStatus;
import com.halaqa.halaqabackend.group.entity.Group;
import com.halaqa.halaqabackend.group.repository.GroupRepository;
import com.halaqa.halaqabackend.user.dto.MeResponse;
import com.halaqa.halaqabackend.user.dto.UserProfileResponse;
import com.halaqa.halaqabackend.user.entity.Link;
import com.halaqa.halaqabackend.user.entity.User;
import com.halaqa.halaqabackend.user.entity.UserPin;
import com.halaqa.halaqabackend.user.entity.UserPinId;
import com.halaqa.halaqabackend.user.entity.UserSetting;
import com.halaqa.halaqabackend.user.repository.UserPinRepository;
import com.halaqa.halaqabackend.user.repository.UserRepository;
import com.halaqa.halaqabackend.user.repository.UserSettingRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.JsonNode;

import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.regex.Pattern;

@Service
public class ProfileService {

    // Same numbers as the frontend's data/limits.js.
    static final int TAGLINE_MAX = 80;
    static final int BIO_MAX = 500;
    static final int UNIVERSITY_MAX = 80;
    static final int MAJOR_MAX = 60;
    static final int YEAR_MAX = 30;
    static final int SKILL_MAX = 30;
    static final int SKILLS_MAX = 20;
    static final int INTEREST_MAX = 30;
    static final int INTERESTS_MAX = 20;
    static final int GOAL_MAX = 60;
    static final int GOALS_MAX = 10;
    static final int LINK_URL_MAX = 200;
    static final int LINK_LABEL_MAX = 30;
    static final int LINKS_MAX = 5;
    static final int PINS_MAX = 2;

    private static final Pattern URL = Pattern.compile("^https?://\\S+$", Pattern.CASE_INSENSITIVE);

    private final UserRepository users;
    private final UserSettingRepository settings;
    private final UserPinRepository pins;
    private final GroupRepository groups;
    private final UserViews views;
    private final PresenceService presence;
    private final ConnectionLookup connections;

    public ProfileService(UserRepository users, UserSettingRepository settings, UserPinRepository pins,
                          GroupRepository groups, UserViews views, PresenceService presence,
                          ConnectionLookup connections) {
        this.users = users;
        this.settings = settings;
        this.pins = pins;
        this.groups = groups;
        this.views = views;
        this.presence = presence;
        this.connections = connections;
    }

    @Transactional(readOnly = true)
    public MeResponse me(String userId) {
        return views.me(current(userId));
    }

    @Transactional(readOnly = true)
    public UserProfileResponse profile(String viewerId, String userId) {
        User user = users.findById(userId)
                .filter(u -> !u.isDeleted())
                .orElseThrow(() -> new NotFoundException("User not found."));
        boolean self = viewerId.equals(userId);
        ConnectionState connection = self ? ConnectionState.NONE : connections.between(viewerId, userId);
        boolean showEmail = self
                || connection.status() == ConnectionStatus.CONNECTED
                || settings.findById(userId).map(UserSetting::isShowEmail).orElse(false);
        Person person = PersonFactory.from(user);
        return new UserProfileResponse(
                person.id(), person.name(), person.initials(), person.avatarUrl(), person.deleted(),
                showEmail ? user.getEmail() : null,
                UserViews.text(user.getTagline()), UserViews.text(user.getBio()), UserViews.text(user.getUniversity()),
                UserViews.text(user.getMajor()), UserViews.text(user.getYear()),
                user.getSkills(), user.getInterests(), user.getGoals(), user.getLinks(),
                self ? user.getPresence() : presence.visible(user),
                user.getCreatedAt(),
                connection);
    }

    @Transactional
    public MeResponse update(String userId, JsonNode body) {
        User user = current(userId);
        for (Map.Entry<String, JsonNode> entry : JsonFields.object(body).properties()) {
            String key = entry.getKey();
            JsonNode value = entry.getValue();
            switch (key) {
                case "name" -> user.setName(Inputs.name(JsonFields.text(value, key)));
                case "tagline" -> user.setTagline(shortText(value, key, TAGLINE_MAX));
                case "bio" -> user.setBio(longText(value, key, BIO_MAX));
                case "university" -> user.setUniversity(shortText(value, key, UNIVERSITY_MAX));
                case "major" -> user.setMajor(shortText(value, key, MAJOR_MAX));
                case "year" -> user.setYear(shortText(value, key, YEAR_MAX));
                case "skills" -> user.setSkills(list(value, key, SKILLS_MAX, SKILL_MAX));
                case "interests" -> user.setInterests(list(value, key, INTERESTS_MAX, INTEREST_MAX));
                case "goals" -> user.setGoals(list(value, key, GOALS_MAX, GOAL_MAX));
                case "links" -> user.setLinks(links(value));
                default -> throw new BadRequestException("This field cannot be changed here.", key);
            }
        }
        return views.me(user);
    }

    /** Replaces the user's pins: delete then insert, because UNIQUE(user_id, position) blocks an in-place swap. */
    @Transactional
    public List<String> setPins(String userId, List<String> groupIds) {
        User user = current(userId);
        List<String> ids = groupIds == null ? List.of() : groupIds;
        if (ids.size() > PINS_MAX) {
            throw new BadRequestException("You can pin at most " + PINS_MAX + " groups.", "groupIds");
        }
        if (new HashSet<>(ids).size() != ids.size()) {
            throw new BadRequestException("A group can be pinned once.", "groupIds");
        }
        List<Group> found = new ArrayList<>();
        for (String id : ids) {
            found.add(groups.findById(id).orElseThrow(() -> new NotFoundException("Group not found.", "id")));
        }
        pins.deleteAllForUser(userId);
        for (int position = 0; position < found.size(); position++) {
            UserPin pin = new UserPin();
            pin.setId(new UserPinId(userId, found.get(position).getId()));
            pin.setUser(user);
            pin.setGroup(found.get(position));
            pin.setPosition((short) position);
            pins.save(pin);
        }
        return pins.findGroupIds(userId);
    }

    User current(String userId) {
        return users.findById(userId)
                .filter(u -> !u.isDeleted())
                .orElseThrow(() -> new NotFoundException("User not found."));
    }

    private static String shortText(JsonNode value, String field, int max) {
        String text = JsonFields.text(value, field);
        String trimmed = text == null ? "" : text.trim();
        return checkLength(trimmed, field, max);
    }

    private static String longText(JsonNode value, String field, int max) {
        String text = JsonFields.text(value, field);
        return checkLength(text == null ? "" : text, field, max);
    }

    private static String checkLength(String text, String field, int max) {
        if (text.length() > max) {
            throw new BadRequestException("Must be at most " + max + " characters.", field);
        }
        return text.isEmpty() ? null : text;
    }

    private static List<String> list(JsonNode value, String field, int maxItems, int maxLength) {
        List<String> items = JsonFields.strings(value, field).stream()
                .map(String::trim)
                .filter(s -> !s.isEmpty())
                .toList();
        if (items.size() > maxItems) {
            throw new BadRequestException("At most " + maxItems + " allowed.", field);
        }
        if (items.stream().anyMatch(s -> s.length() > maxLength)) {
            throw new BadRequestException("Each one must be at most " + maxLength + " characters.", field);
        }
        return new ArrayList<>(items);
    }

    private static List<Link> links(JsonNode value) {
        if (!value.isArray()) {
            throw new BadRequestException("Must be a list.", "links");
        }
        List<Link> links = new ArrayList<>();
        for (JsonNode item : value.values()) {
            if (!item.isObject() || !item.path("label").isString() || !item.path("url").isString()) {
                throw new BadRequestException("Each link needs a label and a url.", "links");
            }
            String label = item.get("label").stringValue().trim();
            String url = item.get("url").stringValue().trim();
            if (label.isEmpty() || label.length() > LINK_LABEL_MAX) {
                throw new BadRequestException("A link label is 1 to " + LINK_LABEL_MAX + " characters.", "links");
            }
            if (url.length() > LINK_URL_MAX || !URL.matcher(url).matches()) {
                throw new BadRequestException("Please enter a valid URL starting with http:// or https://", "links");
            }
            links.add(new Link(label, url));
        }
        if (links.size() > LINKS_MAX) {
            throw new BadRequestException("At most " + LINKS_MAX + " links.", "links");
        }
        return links;
    }
}
