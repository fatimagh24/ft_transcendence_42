package com.halaqa.halaqabackend.message.dto;

import com.halaqa.halaqabackend.message.entity.MessageType;

import java.time.Instant;
import java.util.List;

public record MessageResponse(
        String id,
        String clientId,
        String groupId,
        MessageAuthor author,
        Instant time,
        MessageType type,
        String content,
        List<String> mentions,
        Ref replyTo,
        FileRef file,
        ImageRef image) {

    public record Ref(String id) {
    }

    public record FileRef(String id, String name, long sizeBytes, String url) {
    }

    public record ImageRef(String id, String url, String title, Integer width, Integer height) {
    }
}
