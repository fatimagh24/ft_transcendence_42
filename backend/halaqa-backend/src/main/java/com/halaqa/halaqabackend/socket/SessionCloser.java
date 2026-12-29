package com.halaqa.halaqabackend.socket;

import com.halaqa.halaqabackend.security.SessionsEnded;
import com.halaqa.halaqabackend.user.PresenceTracker;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.messaging.MessageChannel;
import org.springframework.messaging.simp.stomp.StompCommand;
import org.springframework.messaging.simp.stomp.StompHeaderAccessor;
import org.springframework.messaging.support.MessageBuilder;
import org.springframework.stereotype.Component;
import org.springframework.transaction.event.TransactionalEventListener;

import java.nio.charset.StandardCharsets;

// When a user's tokens are revoked (password change or reset, 2FA off, account deleted), their open sockets
// must not outlive them. An ERROR frame goes out on the same outbound channel as every other frame, and
// Spring closes a socket after sending it one.
@Component
public class SessionCloser {

    static final String ENDED = "Your session has ended. Sign in again.";

    private final PresenceTracker sessions;
    private final MessageChannel outbound;

    public SessionCloser(PresenceTracker sessions, @Qualifier("clientOutboundChannel") MessageChannel outbound) {
        this.sessions = sessions;
        this.outbound = outbound;
    }

    @TransactionalEventListener(fallbackExecution = true)
    void sessionsEnded(SessionsEnded event) {
        sessions.sessionsOf(event.userId()).forEach(sessionId -> close(sessionId, ENDED));
    }

    void close(String sessionId, String reason) {
        StompHeaderAccessor error = StompHeaderAccessor.create(StompCommand.ERROR);
        error.setMessage(reason);
        error.setSessionId(sessionId);
        error.setLeaveMutable(true);
        outbound.send(MessageBuilder.createMessage(reason.getBytes(StandardCharsets.UTF_8), error.getMessageHeaders()));
    }
}
