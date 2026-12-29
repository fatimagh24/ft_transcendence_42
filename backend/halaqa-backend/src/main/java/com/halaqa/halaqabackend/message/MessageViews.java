package com.halaqa.halaqabackend.message;

import com.halaqa.halaqabackend.file.FileUrls;
import com.halaqa.halaqabackend.file.entity.File;
import com.halaqa.halaqabackend.message.dto.MessageAuthor;
import com.halaqa.halaqabackend.message.dto.MessageResponse;
import com.halaqa.halaqabackend.message.entity.Message;
import com.halaqa.halaqabackend.message.entity.MessageType;
import com.halaqa.halaqabackend.user.PersonFactory;
import org.springframework.stereotype.Component;

import java.util.List;

// Expects author and file fetched with the message; replyTo is only read for its id.
@Component
public class MessageViews {

    private final FileUrls urls;

    public MessageViews(FileUrls urls) {
        this.urls = urls;
    }

    public MessageResponse view(Message m) {
        MessageAuthor author = m.getAuthor() == null ? null : MessageAuthor.user(PersonFactory.from(m.getAuthor()));
        MessageResponse.Ref replyTo = m.getReplyTo() == null ? null : new MessageResponse.Ref(m.getReplyTo().getId());
        File f = m.getFile();
        MessageResponse.FileRef file = f != null && m.getType() == MessageType.FILE
                ? new MessageResponse.FileRef(f.getId(), f.getName(), f.getSizeBytes(), urls.url(f.getId()))
                : null;
        MessageResponse.ImageRef image = f != null && m.getType() == MessageType.IMAGE
                ? new MessageResponse.ImageRef(f.getId(), urls.url(f.getId()), f.getName(), f.getWidth(), f.getHeight())
                : null;
        return new MessageResponse(m.getId(), m.getClientId(), m.getGroup().getId(), author, m.getCreatedAt(), m.getType(),
                m.getContent(), List.copyOf(m.getMentions()), replyTo, file, image);
    }
}
