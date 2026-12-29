package com.halaqa.halaqabackend.socket;

import com.halaqa.halaqabackend.common.exception.ApiException;
import com.halaqa.halaqabackend.group.GroupAccess;
import com.halaqa.halaqabackend.security.AccessTokens;
import org.springframework.messaging.Message;
import org.springframework.messaging.MessageChannel;
import org.springframework.messaging.simp.stomp.StompHeaderAccessor;
import org.springframework.messaging.support.ChannelInterceptor;
import org.springframework.messaging.support.MessageHeaderAccessor;
import org.springframework.stereotype.Component;

import java.time.Clock;

// Every frame from a client passes here first. CONNECT signs in with the same JWT as HTTP; SUBSCRIBE to a
// group topic needs membership (§8.3: rejected, not ignored); SEND only to /app, so nobody can post
// straight onto a topic and skip the checks. A session lives no longer than the token it connected with:
// once that expires, the next SUBSCRIBE or SEND gets an ERROR frame, which also closes the socket.
@Component
public class StompGuard implements ChannelInterceptor {

    private static final String BEARER = "Bearer ";

    private final AccessTokens tokens;
    private final GroupAccess access;
    private final Revocations revocations;
    private final Clock clock;

    public StompGuard(AccessTokens tokens, GroupAccess access, Revocations revocations, Clock clock) {
        this.tokens = tokens;
        this.access = access;
        this.revocations = revocations;
        this.clock = clock;
    }

    @Override
    public Message<?> preSend(Message<?> message, MessageChannel channel) {
        StompHeaderAccessor stomp = MessageHeaderAccessor.getAccessor(message, StompHeaderAccessor.class);
        if (stomp == null || stomp.getCommand() == null) {
            return message;
        }
        switch (stomp.getCommand()) {
            case CONNECT, STOMP -> stomp.setUser(signIn(stomp.getFirstNativeHeader("Authorization")));
            case SUBSCRIBE -> subscribe(user(stomp), stomp.getDestination());
            case SEND -> {
                user(stomp);
                if (!Destinations.isSend(stomp.getDestination())) {
                    throw new SocketRejected("You can only send to /app/groups/{id}/messages.");
                }
            }
            default -> {
            }
        }
        return message;
    }

    private StompUser signIn(String header) {
        if (header == null || !header.startsWith(BEARER)) {
            throw new SocketRejected("Sign in to continue.");
        }
        return tokens.verify(header.substring(BEARER.length()))
                .map(claims -> new StompUser(claims.userId(), claims.expiresAt()))
                .orElseThrow(() -> new SocketRejected("Sign in to continue."));
    }

    private void subscribe(String userId, String destination) {
        if (Destinations.isUserQueue(destination)) {
            return;
        }
        String groupId = Destinations.groupOfTopic(destination)
                .orElseThrow(() -> new SocketRejected("Unknown destination."));
        try {
            access.member(groupId, userId);
        } catch (ApiException e) {
            throw new SocketRejected(e.getMessage());
        }
        revocations.allow(userId, groupId);
    }

    private String user(StompHeaderAccessor stomp) {
        if (!(stomp.getUser() instanceof StompUser user)) {
            throw new SocketRejected("Sign in to continue.");
        }
        if (!clock.instant().isBefore(user.expiresAt())) {
            throw new SocketRejected("Your session has expired. Sign in again.");
        }
        return user.id();
    }
}
