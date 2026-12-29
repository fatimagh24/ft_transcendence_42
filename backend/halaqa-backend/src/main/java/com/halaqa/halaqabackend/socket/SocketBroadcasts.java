package com.halaqa.halaqabackend.socket;

import com.halaqa.halaqabackend.group.repository.GroupMemberRepository;
import com.halaqa.halaqabackend.message.MessageViews;
import com.halaqa.halaqabackend.message.event.MessagePosted;
import com.halaqa.halaqabackend.message.repository.MessageRepository;
import com.halaqa.halaqabackend.task.event.TaskEvents;
import com.halaqa.halaqabackend.user.PresenceService;
import com.halaqa.halaqabackend.user.PresenceTracker;
import com.halaqa.halaqabackend.user.SettingsService;
import com.halaqa.halaqabackend.user.entity.Presence;
import com.halaqa.halaqabackend.user.repository.UserRepository;
import org.springframework.context.event.EventListener;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.stereotype.Component;
import org.springframework.transaction.event.TransactionalEventListener;
import org.springframework.web.socket.messaging.SessionConnectedEvent;
import org.springframework.web.socket.messaging.SessionDisconnectEvent;

// Pushes to the §8.3 topics. Everything here runs after the change committed, so a client never sees
// a message or a status that was rolled back.
@Component
public class SocketBroadcasts {

    private final SimpMessagingTemplate broker;
    private final MessageRepository messages;
    private final MessageViews views;
    private final UserRepository users;
    private final GroupMemberRepository members;
    private final PresenceTracker tracker;
    private final PresenceService presence;

    public SocketBroadcasts(SimpMessagingTemplate broker, MessageRepository messages, MessageViews views,
                            UserRepository users, GroupMemberRepository members, PresenceTracker tracker,
                            PresenceService presence) {
        this.broker = broker;
        this.messages = messages;
        this.views = views;
        this.users = users;
        this.members = members;
        this.tracker = tracker;
        this.presence = presence;
    }

    public record PresenceUpdate(String userId, Presence presence) {
    }

    // Deadlines are private per viewer (§6.2), so the frame says what changed and the board reloads
    // through GET /tasks, which applies the visibility rule for each member.
    public record TaskChange(String action, String id, String groupId) {
    }

    @TransactionalEventListener
    void messagePosted(MessagePosted event) {
        messages.findView(event.messageId())
                .ifPresent(message -> broker.convertAndSend(Destinations.messages(event.groupId()), views.view(message)));
    }

    @TransactionalEventListener
    void taskChanged(TaskEvents event) {
        String action = switch (event) {
            case TaskEvents.Created created -> "CREATED";
            case TaskEvents.Updated updated -> "UPDATED";
            case TaskEvents.Deleted deleted -> "DELETED";
        };
        broker.convertAndSend(Destinations.tasks(event.groupId()), new TaskChange(action, event.taskId(), event.groupId()));
    }

    @EventListener
    void connected(SessionConnectedEvent event) {
        String sessionId = (String) event.getMessage().getHeaders().get("simpSessionId");
        if (event.getUser() != null && sessionId != null && tracker.connected(event.getUser().getName(), sessionId)) {
            announce(event.getUser().getName());
        }
    }

    @EventListener
    void disconnected(SessionDisconnectEvent event) {
        tracker.disconnected(event.getSessionId()).ifPresent(this::announce);
    }

    @TransactionalEventListener
    void presenceChanged(SettingsService.PresenceChanged event) {
        announce(event.userId());
    }

    private void announce(String userId) {
        users.findById(userId).ifPresent(user -> {
            PresenceUpdate update = new PresenceUpdate(userId, presence.visible(user));
            members.findGroupIds(userId).forEach(groupId -> broker.convertAndSend(Destinations.presence(groupId), update));
        });
    }
}
