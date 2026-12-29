package com.halaqa.halaqabackend.message;

import com.halaqa.halaqabackend.group.entity.Group;
import com.halaqa.halaqabackend.message.entity.Message;
import com.halaqa.halaqabackend.message.entity.MessageType;
import com.halaqa.halaqabackend.message.event.MessagePosted;
import com.halaqa.halaqabackend.message.repository.MessageRepository;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.stereotype.Component;

import java.time.Clock;

// Server-written lines in a group thread (§8.1 type "system", WS-36): joins, leaves, kicks, hand-overs.
@Component
public class SystemMessages {

    private final MessageRepository messages;
    private final ApplicationEventPublisher events;
    private final Clock clock;

    public SystemMessages(MessageRepository messages, ApplicationEventPublisher events, Clock clock) {
        this.messages = messages;
        this.events = events;
        this.clock = clock;
    }

    public void joined(Group group, String name) {
        post(group, name + " joined the group");
    }

    public void left(Group group, String name) {
        post(group, name + " left the group");
    }

    public void removed(Group group, String name) {
        post(group, name + " was removed from the group");
    }

    public void newOwner(Group group, String name) {
        post(group, name + " is now the owner");
    }

    private void post(Group group, String text) {
        Message message = new Message();
        message.setGroup(group);
        message.setType(MessageType.SYSTEM);
        message.setContent(text);
        messages.save(message);
        group.setLastActiveAt(clock.instant());
        events.publishEvent(new MessagePosted(message.getId(), group.getId(), true));
    }
}
