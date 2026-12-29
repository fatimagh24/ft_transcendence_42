package com.halaqa.halaqabackend.message.dto;

import java.util.List;

// SEND /app/groups/{id}/messages (§8.3). type stays a string so "system" can get its own 400.
public record SendMessageRequest(String clientId, String type, String content, String fileId, List<String> mentions,
                                 String replyToId) {
}
