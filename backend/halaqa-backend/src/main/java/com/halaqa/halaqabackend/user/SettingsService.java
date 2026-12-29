package com.halaqa.halaqabackend.user;

import com.halaqa.halaqabackend.auth.repository.TwoFactorRepository;
import com.halaqa.halaqabackend.common.exception.BadRequestException;
import com.halaqa.halaqabackend.common.json.JsonFields;
import com.halaqa.halaqabackend.common.model.LabeledEnum;
import com.halaqa.halaqabackend.user.dto.SettingsResponse;
import com.halaqa.halaqabackend.user.entity.MessagesMode;
import com.halaqa.halaqabackend.user.entity.PauseDuration;
import com.halaqa.halaqabackend.user.entity.Presence;
import com.halaqa.halaqabackend.user.entity.Theme;
import com.halaqa.halaqabackend.user.entity.TimeFormat;
import com.halaqa.halaqabackend.user.entity.User;
import com.halaqa.halaqabackend.user.entity.UserSetting;
import com.halaqa.halaqabackend.user.repository.UserSettingRepository;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.JsonNode;

import java.time.Instant;
import java.time.LocalTime;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.time.format.DateTimeParseException;
import java.util.EnumSet;
import java.util.Map;
import java.util.function.Consumer;
import java.util.regex.Pattern;

@Service
public class SettingsService {

    private static final Pattern HH_MM = Pattern.compile("^([01][0-9]|2[0-3]):[0-5][0-9]$");
    private static final DateTimeFormatter TIME = DateTimeFormatter.ofPattern("HH:mm");
    private static final EnumSet<Presence> CHOOSABLE = EnumSet.of(Presence.ONLINE, Presence.IDLE, Presence.DND, Presence.INVISIBLE);

    private final ProfileService profiles;
    private final UserSettingRepository settings;
    private final TwoFactorRepository twoFactor;
    private final ApplicationEventPublisher events;

    public SettingsService(ProfileService profiles, UserSettingRepository settings, TwoFactorRepository twoFactor,
                           ApplicationEventPublisher events) {
        this.profiles = profiles;
        this.settings = settings;
        this.twoFactor = twoFactor;
        this.events = events;
    }

    /** Published when a user picks a new status, so open group rosters can be told (§8.3 presence). */
    public record PresenceChanged(String userId) {
    }

    @Transactional
    public SettingsResponse get(String userId) {
        User user = profiles.current(userId);
        return view(user, settingsOf(user));
    }

    // Only the keys sent change (§4.2): two fast toggles must not overwrite each other.
    @Transactional
    public SettingsResponse update(String userId, JsonNode body) {
        User user = profiles.current(userId);
        UserSetting s = settingsOf(user);
        Presence before = user.getPresence();
        for (Map.Entry<String, JsonNode> entry : JsonFields.object(body).properties()) {
            String key = entry.getKey();
            JsonNode value = entry.getValue();
            switch (key) {
                case "theme" -> s.setTheme(label(Theme.class, value, key));
                case "timeFormat" -> s.setTimeFormat(label(TimeFormat.class, value, key));
                case "messagesMode" -> s.setMessagesMode(label(MessagesMode.class, value, key));
                case "messages_inApp" -> flag(value, key, s::setMessagesInApp);
                case "messages_email" -> flag(value, key, s::setMessagesEmail);
                case "taskAssigned_inApp" -> flag(value, key, s::setTaskAssignedInApp);
                case "taskAssigned_email" -> flag(value, key, s::setTaskAssignedEmail);
                case "taskDue_inApp" -> flag(value, key, s::setTaskDueInApp);
                case "taskDue_email" -> flag(value, key, s::setTaskDueEmail);
                case "taskUpdates_inApp" -> flag(value, key, s::setTaskUpdatesInApp);
                case "taskUpdates_email" -> flag(value, key, s::setTaskUpdatesEmail);
                case "groupActivity_inApp" -> flag(value, key, s::setGroupActivityInApp);
                case "groupActivity_email" -> flag(value, key, s::setGroupActivityEmail);
                case "joinRequests_inApp" -> flag(value, key, s::setJoinRequestsInApp);
                case "joinRequests_email" -> flag(value, key, s::setJoinRequestsEmail);
                case "connections_inApp" -> flag(value, key, s::setConnectionsInApp);
                case "connections_email" -> flag(value, key, s::setConnectionsEmail);
                case "pauseUntil" -> s.setPauseUntil(instant(value, key));
                case "pauseDuration" -> s.setPauseDuration(label(PauseDuration.class, value, key));
                case "pauseCustom" -> s.setPauseCustom(hhmm(value, key));
                case "quietHoursEnabled" -> flag(value, key, s::setQuietHoursEnabled);
                case "quietHoursStart" -> s.setQuietHoursStart(LocalTime.parse(hhmm(value, key), TIME));
                case "quietHoursEnd" -> s.setQuietHoursEnd(LocalTime.parse(hhmm(value, key), TIME));
                case "timeZone" -> s.setTimeZone(zone(value, key));
                case "presence" -> user.setPresence(presence(value, key));
                case "showEmail" -> flag(value, key, s::setShowEmail);
                case "twoFactorEnabled" -> throw new BadRequestException(
                        "Two-factor authentication is turned on and off in its own section.", key);
                default -> throw new BadRequestException("Unknown setting.", key);
            }
        }
        if (user.getPresence() != before) {
            events.publishEvent(new PresenceChanged(userId));
        }
        return view(user, s);
    }

    private UserSetting settingsOf(User user) {
        return settings.findById(user.getId()).orElseGet(() -> {
            UserSetting created = new UserSetting();
            created.setUser(user);
            return settings.save(created);
        });
    }

    private SettingsResponse view(User user, UserSetting s) {
        return new SettingsResponse(
                s.getTheme(), s.getTimeFormat(), s.getMessagesMode(),
                s.isMessagesInApp(), s.isMessagesEmail(),
                s.isTaskAssignedInApp(), s.isTaskAssignedEmail(),
                s.isTaskDueInApp(), s.isTaskDueEmail(),
                s.isTaskUpdatesInApp(), s.isTaskUpdatesEmail(),
                s.isGroupActivityInApp(), s.isGroupActivityEmail(),
                s.isJoinRequestsInApp(), s.isJoinRequestsEmail(),
                s.isConnectionsInApp(), s.isConnectionsEmail(),
                s.getPauseUntil(), s.getPauseDuration(), s.getPauseCustom(),
                s.isQuietHoursEnabled(), s.getQuietHoursStart().format(TIME), s.getQuietHoursEnd().format(TIME),
                s.getTimeZone(),
                user.getPresence(), s.isShowEmail(),
                twoFactor.isEnabled(user.getId()));
    }

    private static <E extends Enum<E> & LabeledEnum> E label(Class<E> type, JsonNode value, String key) {
        String text = value.isString() ? value.stringValue() : null;
        return LabeledEnum.fromLabel(type, text).orElseThrow(() -> new BadRequestException("Not a valid choice.", key));
    }

    private static void flag(JsonNode value, String key, Consumer<Boolean> setter) {
        setter.accept(JsonFields.bool(value, key));
    }

    private static String hhmm(JsonNode value, String key) {
        String text = value.isString() ? value.stringValue() : "";
        if (!HH_MM.matcher(text).matches()) {
            throw new BadRequestException("Use HH:MM, from 00:00 to 23:59.", key);
        }
        return text;
    }

    // Region names only ("Europe/Paris"): a fixed offset would be wrong half the year.
    private static String zone(JsonNode value, String key) {
        String text = value.isString() ? value.stringValue() : "";
        if (!ZoneId.getAvailableZoneIds().contains(text)) {
            throw new BadRequestException("Not a known time zone.", key);
        }
        return text;
    }

    private static Instant instant(JsonNode value, String key) {
        if (value.isNull()) {
            return null;
        }
        try {
            return Instant.parse(JsonFields.text(value, key));
        } catch (DateTimeParseException e) {
            throw new BadRequestException("Must be an ISO-8601 UTC time.", key);
        }
    }

    private static Presence presence(JsonNode value, String key) {
        String text = value.isString() ? value.stringValue() : "";
        return CHOOSABLE.stream()
                .filter(p -> p.name().equals(text))
                .findFirst()
                .orElseThrow(() -> new BadRequestException("Choose ONLINE, IDLE, DND or INVISIBLE.", key));
    }
}
