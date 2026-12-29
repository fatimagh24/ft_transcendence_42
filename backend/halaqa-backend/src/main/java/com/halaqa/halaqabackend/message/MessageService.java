package com.halaqa.halaqabackend.message;

import com.halaqa.halaqabackend.common.dto.PageResponse;
import com.halaqa.halaqabackend.common.exception.BadRequestException;
import com.halaqa.halaqabackend.common.exception.ForbiddenException;
import com.halaqa.halaqabackend.file.entity.File;
import com.halaqa.halaqabackend.file.entity.FileSource;
import com.halaqa.halaqabackend.file.repository.FileRepository;
import com.halaqa.halaqabackend.group.GroupAccess;
import com.halaqa.halaqabackend.group.GroupPermissions;
import com.halaqa.halaqabackend.group.entity.Group;
import com.halaqa.halaqabackend.group.entity.GroupMember;
import com.halaqa.halaqabackend.group.repository.GroupMemberRepository;
import com.halaqa.halaqabackend.message.dto.MessageResponse;
import com.halaqa.halaqabackend.message.dto.SendMessageRequest;
import com.halaqa.halaqabackend.message.entity.Message;
import com.halaqa.halaqabackend.message.entity.MessageType;
import com.halaqa.halaqabackend.message.event.MessagePosted;
import com.halaqa.halaqabackend.message.repository.MessageRepository;
import com.halaqa.halaqabackend.notification.entity.NotificationType;
import com.halaqa.halaqabackend.notification.repository.NotificationRepository;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Clock;
import java.util.ArrayList;
import java.util.Collections;
import java.util.HashSet;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Objects;
import java.util.Set;

@Service
public class MessageService {

    // LIMITS.MESSAGE_MAX in the frontend.
    static final int CONTENT_MAX = 2000;
    static final int PAGE_DEFAULT = 50;
    static final int PAGE_MAX = 100;
    static final int CLIENT_ID_MAX = 36;
    public static final String EVERYONE = "everyone";

    private final MessageRepository messages;
    private final GroupMemberRepository members;
    private final FileRepository files;
    private final NotificationRepository notifications;
    private final GroupAccess access;
    private final MessageViews views;
    private final ApplicationEventPublisher events;
    private final Clock clock;

    public MessageService(MessageRepository messages, GroupMemberRepository members, FileRepository files,
                          NotificationRepository notifications, GroupAccess access, MessageViews views,
                          ApplicationEventPublisher events, Clock clock) {
        this.messages = messages;
        this.members = members;
        this.files = files;
        this.notifications = notifications;
        this.access = access;
        this.views = views;
        this.events = events;
        this.clock = clock;
    }

    @Transactional
    public PageResponse<MessageResponse> history(String userId, String groupId, String before, String limit) {
        access.member(groupId, userId);
        int size = pageSize(limit);
        PageRequest page = PageRequest.of(0, size);
        List<Message> newestFirst;
        if (before == null || before.isBlank()) {
            newestFirst = messages.findNewest(groupId, page);
        } else {
            Message cursor = messages.findInGroup(before, groupId)
                    .orElseThrow(() -> new BadRequestException("That message is not in this group.", "before"));
            newestFirst = messages.findBefore(groupId, cursor.getCreatedAt(), cursor.getId(), page);
        }
        List<MessageResponse> items = new ArrayList<>(newestFirst.stream().map(views::view).toList());
        Collections.reverse(items);
        // Opening the thread is reading it: the group's "n unread messages" row goes (§10.3).
        notifications.deleteForGroup(userId, groupId, NotificationType.MESSAGES);
        return new PageResponse<>(items, 0, size, messages.countInGroup(groupId));
    }

    private static int pageSize(String limit) {
        if (limit == null || limit.isBlank()) {
            return PAGE_DEFAULT;
        }
        try {
            return Math.clamp(Long.parseLong(limit.strip()), 1, PAGE_MAX);
        } catch (NumberFormatException e) {
            throw new BadRequestException("limit must be a number.", "limit");
        }
    }

    @Transactional
    public String send(String userId, String groupId, SendMessageRequest request) {
        GroupMember me = access.member(groupId, userId);
        Group group = me.getGroup();
        MessageType type = type(request.type());
        String clientId = clientId(request.clientId());
        if (clientId != null) {
            var earlier = messages.findByClientId(groupId, clientId);
            if (earlier.isPresent()) {
                return resend(earlier.get(), userId);
            }
        }
        String content = request.content() == null ? "" : request.content();
        if (content.length() > CONTENT_MAX) {
            throw new BadRequestException("Message must be at most %d characters.".formatted(CONTENT_MAX), "content");
        }

        Message message = new Message();
        message.setGroup(group);
        message.setAuthor(me.getUser());
        message.setClientId(clientId);
        message.setType(type);
        message.setContent(content);
        message.setFile(attachment(type, request.fileId(), groupId, userId, content));
        message.setMentions(mentions(me, request.mentions()));
        message.setReplyTo(replyTo(request.replyToId(), groupId));
        messages.save(message);
        group.setLastActiveAt(clock.instant());
        events.publishEvent(new MessagePosted(message.getId(), groupId, true));
        return message.getId();
    }

    // A retry with the same clientId gets the stored message again instead of a duplicate.
    private String resend(Message earlier, String userId) {
        if (earlier.getAuthor() == null || !earlier.getAuthor().getId().equals(userId)) {
            throw new BadRequestException("That clientId is already taken.", "clientId");
        }
        events.publishEvent(new MessagePosted(earlier.getId(), earlier.getGroup().getId(), false));
        return earlier.getId();
    }

    private static MessageType type(String label) {
        if (label == null) {
            throw new BadRequestException("Message type must be text, file or image.", "type");
        }
        MessageType type;
        try {
            type = MessageType.of(label);
        } catch (IllegalArgumentException e) {
            throw new BadRequestException("Message type must be text, file or image.", "type");
        }
        if (type == MessageType.SYSTEM) {
            throw new BadRequestException("System messages are written by the server.", "type");
        }
        return type;
    }

    private static String clientId(String clientId) {
        if (clientId == null || clientId.isBlank()) {
            return null;
        }
        if (clientId.length() > CLIENT_ID_MAX) {
            throw new BadRequestException("clientId must be at most %d characters.".formatted(CLIENT_ID_MAX), "clientId");
        }
        return clientId;
    }

    // An attachment is a CHAT file the sender uploaded to this group and has not sent yet.
    private File attachment(MessageType type, String fileId, String groupId, String userId, String content) {
        if (type == MessageType.TEXT) {
            if (content.isBlank()) {
                throw new BadRequestException("Write a message first.", "content");
            }
            if (fileId != null) {
                throw new BadRequestException("A text message has no attachment.", "file");
            }
            return null;
        }
        if (fileId == null || fileId.isBlank()) {
            throw new BadRequestException("Attach a file first.", "file");
        }
        File file = files.findInGroup(fileId, groupId)
                .filter(f -> f.getSource() == FileSource.CHAT)
                .filter(f -> f.getUploadedBy().getId().equals(userId))
                .orElseThrow(() -> new BadRequestException("Upload the file to this chat first.", "file"));
        if (type == MessageType.IMAGE && file.getWidth() == null) {
            throw new BadRequestException("That file is not an image.", "file");
        }
        if (messages.isAttached(file.getId())) {
            throw new BadRequestException("That file was already sent.", "file");
        }
        return file;
    }

    // Kept: members of the group, and "everyone" from the owner or a leader (§8.1). Unknown ids are dropped.
    private List<String> mentions(GroupMember me, List<String> requested) {
        if (requested == null || requested.isEmpty()) {
            return new ArrayList<>();
        }
        Set<String> wanted = new LinkedHashSet<>();
        requested.stream().filter(Objects::nonNull).map(String::strip).filter(id -> !id.isEmpty()).forEach(wanted::add);
        if (wanted.contains(EVERYONE) && !GroupPermissions.isLeader(me.getRole())) {
            throw new ForbiddenException("Only the owner and leaders can mention everyone.", "mentions");
        }
        Set<String> roster = new HashSet<>(members.findUserIds(me.getGroup().getId()));
        return new ArrayList<>(wanted.stream().filter(id -> id.equals(EVERYONE) || roster.contains(id)).toList());
    }

    private Message replyTo(String replyToId, String groupId) {
        if (replyToId == null || replyToId.isBlank()) {
            return null;
        }
        return messages.findInGroup(replyToId, groupId)
                .filter(m -> m.getType() != MessageType.SYSTEM)
                .orElseThrow(() -> new BadRequestException("The message you replied to is not in this group.", "replyToId"));
    }
}
