package com.halaqa.halaqabackend.notification;

import com.halaqa.halaqabackend.group.entity.Group;
import com.halaqa.halaqabackend.group.repository.GroupMemberRepository;
import com.halaqa.halaqabackend.message.entity.Message;
import com.halaqa.halaqabackend.message.entity.MessageType;
import com.halaqa.halaqabackend.message.event.MessagePosted;
import com.halaqa.halaqabackend.message.repository.MessageRepository;
import com.halaqa.halaqabackend.notification.entity.NotificationType;
import com.halaqa.halaqabackend.notification.entity.TargetType;
import org.springframework.stereotype.Component;
import org.springframework.transaction.event.TransactionalEventListener;

import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Set;

// MENTION and MESSAGES (§10.3), decided per recipient: a message that mentions you (by id, through
// everyone, or by replying to you) gives you a MENTION row; otherwise it bumps your MESSAGES row. Never both.
@Component
class ChatNotifications {

    private static final String EVERYONE = "everyone";

    private final NotificationService notifications;
    private final MessageRepository messages;
    private final GroupMemberRepository members;
    private final SafeRun safe;

    ChatNotifications(NotificationService notifications, MessageRepository messages, GroupMemberRepository members,
                      SafeRun safe) {
        this.notifications = notifications;
        this.messages = messages;
        this.members = members;
        this.safe = safe;
    }

    @TransactionalEventListener
    void messagePosted(MessagePosted e) {
        if (!e.fresh()) {
            return;
        }
        safe.run("MESSAGES", () -> messages.findForNotification(e.messageId()).ifPresent(this::notify));
    }

    private void notify(Message message) {
        if (message.getType() == MessageType.SYSTEM || message.getAuthor() == null) {
            return;
        }
        Group group = message.getGroup();
        String authorId = message.getAuthor().getId();
        List<String> roster = members.findUserIds(group.getId());

        Set<String> mentioned = new HashSet<>(message.getMentions().contains(EVERYONE) ? roster : message.getMentions());
        mentioned.retainAll(roster);
        Set<String> repliedTo = new HashSet<>();
        if (message.getReplyTo() != null && message.getReplyTo().getAuthor() != null) {
            String replied = message.getReplyTo().getAuthor().getId();
            if (roster.contains(replied) && !mentioned.contains(replied)) {
                repliedTo.add(replied);
            }
        }
        List<String> rest = new ArrayList<>();
        for (String id : roster) {
            if (!mentioned.contains(id) && !repliedTo.contains(id)) {
                rest.add(id);
            }
        }

        String author = message.getAuthor().getName();
        notifications.emit(mention(author + " mentioned you", group, authorId), mentioned);
        notifications.emit(mention(author + " replied to you", group, authorId), repliedTo);
        notifications.bumpMessages(group.getId(), group.getName(), authorId, rest);
    }

    private static Draft mention(String title, Group group, String authorId) {
        return new Draft(NotificationType.MENTION, title, group.getId(), group.getName(), authorId,
                TargetType.WORKSPACE, group.getId());
    }
}
