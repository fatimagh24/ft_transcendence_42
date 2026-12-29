package com.halaqa.halaqabackend.socket;

import com.halaqa.halaqabackend.common.exception.ApiException;
import com.halaqa.halaqabackend.message.MessageService;
import com.halaqa.halaqabackend.message.dto.SendMessageRequest;
import org.springframework.messaging.converter.MessageConversionException;
import org.springframework.messaging.handler.annotation.DestinationVariable;
import org.springframework.messaging.handler.annotation.MessageExceptionHandler;
import org.springframework.messaging.handler.annotation.MessageMapping;
import org.springframework.messaging.handler.annotation.Payload;
import org.springframework.messaging.simp.annotation.SendToUser;
import org.springframework.stereotype.Controller;

import java.security.Principal;

@Controller
public class ChatSocketController {

    private final MessageService messages;

    public ChatSocketController(MessageService messages) {
        this.messages = messages;
    }

    static class Refused extends RuntimeException {
        private final ApiException cause;
        private final String clientId;

        Refused(ApiException cause, String clientId) {
            super(cause.getMessage(), cause);
            this.cause = cause;
            this.clientId = clientId;
        }
    }

    // The stored message reaches the sender like everyone else, on the group topic, after commit.
    @MessageMapping("/groups/{groupId}/messages")
    public void send(@DestinationVariable String groupId, @Payload SendMessageRequest request, Principal user) {
        try {
            messages.send(user.getName(), groupId, request);
        } catch (ApiException e) {
            throw new Refused(e, request.clientId());
        }
    }

    @MessageExceptionHandler
    @SendToUser(destinations = "/queue/errors", broadcast = false)
    public SocketError refused(Refused e) {
        return new SocketError(e.cause.getMessage(), e.cause.getField(), e.cause.getCode(), e.cause.getStatus().value(),
                e.clientId);
    }

    @MessageExceptionHandler
    @SendToUser(destinations = "/queue/errors", broadcast = false)
    public SocketError unreadable(MessageConversionException e) {
        return new SocketError("The message is not valid JSON.", null, null, 400, null);
    }
}
