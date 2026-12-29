package com.halaqa.halaqabackend.socket;

import org.springframework.messaging.MessagingException;

// A frame the server refuses: CONNECT without a valid token, SUBSCRIBE outside your groups, SEND to a topic.
// The client gets an ERROR frame carrying this message.
public class SocketRejected extends MessagingException {

    public SocketRejected(String message) {
        super(message);
    }
}
