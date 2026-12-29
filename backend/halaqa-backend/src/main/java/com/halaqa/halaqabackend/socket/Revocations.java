package com.halaqa.halaqabackend.socket;

import com.halaqa.halaqabackend.group.event.GroupEvents;
import com.halaqa.halaqabackend.user.PresenceTracker;
import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.messaging.Message;
import org.springframework.messaging.MessageChannel;
import org.springframework.messaging.simp.SimpMessageHeaderAccessor;
import org.springframework.messaging.simp.SimpMessageType;
import org.springframework.messaging.support.ChannelInterceptor;
import org.springframework.stereotype.Component;
import org.springframework.transaction.event.TransactionalEventListener;

import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;

// Membership is checked when a topic is subscribed, but a subscription outlives it. Someone who leaves,
// is removed, or whose group is deleted keeps the socket open; this drops every group frame meant for them
// on the way out, until they join (or subscribe as a member) again. It runs before the broadcasts of the
// same commit, so the removed person does not even get the "was removed" line, and someone let back in
// gets their own "joined" line.
@Component
public class Revocations implements ChannelInterceptor {

    private final Set<String> revoked = ConcurrentHashMap.newKeySet();
    private final PresenceTracker sessions;

    public Revocations(PresenceTracker sessions) {
        this.sessions = sessions;
    }

    void allow(String userId, String groupId) {
        revoked.remove(key(userId, groupId));
    }

    @TransactionalEventListener
    @Order(Ordered.HIGHEST_PRECEDENCE)
    void left(GroupEvents.MemberLeft event) {
        revoked.add(key(event.userId(), event.groupId()));
    }

    @TransactionalEventListener
    @Order(Ordered.HIGHEST_PRECEDENCE)
    void removed(GroupEvents.MemberRemoved event) {
        revoked.add(key(event.userId(), event.groupId()));
    }

    @TransactionalEventListener
    @Order(Ordered.HIGHEST_PRECEDENCE)
    void deleted(GroupEvents.GroupDeleted event) {
        event.formerMemberIds().forEach(userId -> revoked.add(key(userId, event.groupId())));
    }

    @TransactionalEventListener
    @Order(Ordered.HIGHEST_PRECEDENCE)
    void joined(GroupEvents.MemberJoined event) {
        allow(event.userId(), event.groupId());
    }

    @Override
    public Message<?> preSend(Message<?> message, MessageChannel channel) {
        if (SimpMessageHeaderAccessor.getMessageType(message.getHeaders()) != SimpMessageType.MESSAGE) {
            return message;
        }
        String groupId = Destinations.groupOfTopic(SimpMessageHeaderAccessor.getDestination(message.getHeaders())).orElse(null);
        String sessionId = SimpMessageHeaderAccessor.getSessionId(message.getHeaders());
        if (groupId == null || sessionId == null) {
            return message;
        }
        boolean blocked = sessions.userOf(sessionId).map(userId -> revoked.contains(key(userId, groupId))).orElse(false);
        return blocked ? null : message;
    }

    private static String key(String userId, String groupId) {
        return userId + "|" + groupId;
    }
}
