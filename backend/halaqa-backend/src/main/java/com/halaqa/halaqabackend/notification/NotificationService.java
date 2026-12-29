package com.halaqa.halaqabackend.notification;

import com.halaqa.halaqabackend.common.exception.BadRequestException;
import com.halaqa.halaqabackend.common.exception.NotFoundException;
import com.halaqa.halaqabackend.common.json.JsonFields;
import com.halaqa.halaqabackend.group.repository.GroupRepository;
import com.halaqa.halaqabackend.notification.NotificationRules.Decision;
import com.halaqa.halaqabackend.notification.dto.NotificationResponse;
import com.halaqa.halaqabackend.notification.entity.Notification;
import com.halaqa.halaqabackend.notification.entity.NotificationType;
import com.halaqa.halaqabackend.notification.repository.NotificationRepository;
import com.halaqa.halaqabackend.user.entity.User;
import com.halaqa.halaqabackend.user.entity.UserSetting;
import com.halaqa.halaqabackend.user.repository.UserRepository;
import com.halaqa.halaqabackend.user.repository.UserSettingRepository;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.JsonNode;

import java.time.Clock;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Collection;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.UUID;
import java.util.function.Function;
import java.util.stream.Collectors;

// Every notification goes through here (§10.3): a row per recipient that should see it,
// held while they are paused or in quiet hours, and an email when its switch is on and nothing holds it.
// Its own transaction: the sources call it after their change committed.
@Service
public class NotificationService {

    private final NotificationRepository notifications;
    private final UserRepository users;
    private final UserSettingRepository settings;
    private final GroupRepository groups;
    private final ApplicationEventPublisher events;
    private final Clock clock;

    public NotificationService(NotificationRepository notifications, UserRepository users,
                               UserSettingRepository settings, GroupRepository groups,
                               ApplicationEventPublisher events, Clock clock) {
        this.notifications = notifications;
        this.users = users;
        this.settings = settings;
        this.groups = groups;
        this.events = events;
        this.clock = clock;
    }

    // Read after this transaction commits: the rows to push and the emails to send.
    record Delivered(List<String> pushIds, List<Email> emails) {
    }

    record Email(String to, String subject) {
    }

    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void emit(Draft draft, Collection<String> recipientIds) {
        emit(draft, recipientIds, Set.of());
    }

    // alwaysOnFor: recipients who get it whatever their switches say (the new owner of a group).
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void emit(Draft draft, Collection<String> recipientIds, Set<String> alwaysOnFor) {
        Instant now = clock.instant();
        List<String> pushIds = new ArrayList<>();
        List<Email> emails = new ArrayList<>();
        for (Recipient r : recipients(recipientIds, draft.actorId())) {
            boolean alwaysOn = NotificationRules.alwaysOn(draft.type()) || alwaysOnFor.contains(r.user().getId());
            Decision decision = NotificationRules.decide(r.settings(), draft.type(), alwaysOn, now);
            if (decision.inApp()) {
                Notification row = row(draft, r.user(), now, decision);
                notifications.save(row);
                if (!decision.held()) {
                    pushIds.add(row.getId());
                }
            }
            if (decision.email()) {
                emails.add(new Email(r.user().getEmail(), draft.title()));
            }
        }
        published(pushIds, emails);
    }

    // MESSAGES is one row per group, bumped in place (§10.3); the email goes out with every bump
    // while the switch allows it, like the row moving back to the top.
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void bumpMessages(String groupId, String groupName, String actorId, Collection<String> recipientIds) {
        Instant now = clock.instant();
        List<String> pushIds = new ArrayList<>();
        List<Email> emails = new ArrayList<>();
        for (Recipient r : recipients(recipientIds, actorId)) {
            Decision decision = NotificationRules.decide(r.settings(), NotificationType.MESSAGES, false, now);
            if (decision.inApp()) {
                String id = notifications.bumpMessages(UUID.randomUUID().toString(), r.user().getId(), actorId,
                        groupId, groupName, now, decision.held());
                if (!decision.held()) {
                    pushIds.add(id);
                }
            }
            if (decision.email()) {
                emails.add(new Email(r.user().getEmail(), "New messages in " + groupName));
            }
        }
        published(pushIds, emails);
    }

    // A held row reaches the bell once neither the pause nor quiet hours hold it any more,
    // with the release time as its time; its email was dropped when it was held (§10.3).
    @Transactional
    public int releaseHeld(String userId) {
        Instant now = clock.instant();
        UserSetting s = settings.findById(userId).orElseGet(UserSetting::new);
        if (NotificationRules.held(s, now)) {
            return 0;
        }
        List<String> released = new ArrayList<>();
        for (Notification row : notifications.findHeld(userId)) {
            row.setHeld(false);
            row.setDeliverAt(now);
            released.add(row.getId());
        }
        published(released, List.of());
        return released.size();
    }

    @Transactional(readOnly = true)
    public List<NotificationResponse> list(String userId) {
        return notifications.findDelivered(userId).stream().map(NotificationViews::view).toList();
    }

    // { "all": true } marks everything; otherwise { "ids": [...] }, where ids that are not mine are ignored.
    @Transactional
    public List<NotificationResponse> markRead(String userId, JsonNode body) {
        JsonNode request = JsonFields.object(body);
        JsonNode all = request.get("all");
        if (all != null && !all.isNull()) {
            if (!JsonFields.bool(all, "all")) {
                throw new BadRequestException("Send { \"all\": true } or a list of ids.", "all");
            }
            notifications.markAllRead(userId);
        } else {
            JsonNode ids = request.get("ids");
            if (ids == null) {
                throw new BadRequestException("Send { \"all\": true } or a list of ids.", "ids");
            }
            List<String> wanted = JsonFields.strings(ids, "ids");
            if (!wanted.isEmpty()) {
                notifications.markRead(userId, wanted);
            }
        }
        return list(userId);
    }

    @Transactional
    public List<NotificationResponse> delete(String userId, String id) {
        if (notifications.deleteOwn(id, userId) == 0) {
            throw new NotFoundException("Notification not found.", "id");
        }
        return list(userId);
    }

    private void published(List<String> pushIds, List<Email> emails) {
        if (!pushIds.isEmpty() || !emails.isEmpty()) {
            events.publishEvent(new Delivered(pushIds, emails));
        }
    }

    private record Recipient(User user, UserSetting settings) {
    }

    // The actor never notifies themselves, and a deleted account gets nothing.
    private List<Recipient> recipients(Collection<String> ids, String actorId) {
        List<String> wanted = ids.stream().filter(Objects::nonNull).filter(id -> !id.equals(actorId)).distinct().toList();
        if (wanted.isEmpty()) {
            return List.of();
        }
        Map<String, UserSetting> byUser = settings.findAllById(wanted).stream()
                .collect(Collectors.toMap(UserSetting::getUserId, Function.identity()));
        return users.findAllById(wanted).stream()
                .filter(user -> !user.isDeleted())
                .map(user -> new Recipient(user, byUser.getOrDefault(user.getId(), new UserSetting())))
                .toList();
    }

    private Notification row(Draft draft, User user, Instant now, Decision decision) {
        Notification n = new Notification();
        n.setUser(user);
        n.setType(draft.type());
        n.setTitle(draft.title());
        if (draft.actorId() != null) {
            n.setActor(users.getReferenceById(draft.actorId()));
        }
        if (draft.groupId() != null && groups.existsById(draft.groupId())) {
            n.setGroup(groups.getReferenceById(draft.groupId()));
        }
        n.setGroupName(draft.groupName());
        n.setTargetType(draft.targetType());
        n.setTargetId(draft.targetId());
        n.setDeliverAt(now);
        n.setHeld(decision.held());
        if (decision.email()) {
            n.setEmailSentAt(now);
        }
        return n;
    }
}
