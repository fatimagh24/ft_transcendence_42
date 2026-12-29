package com.halaqa.halaqabackend.message;

import com.halaqa.halaqabackend.common.dto.PageResponse;
import com.halaqa.halaqabackend.message.dto.MessageResponse;
import com.halaqa.halaqabackend.security.AuthUser;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
public class MessageController {

    private final MessageService messages;

    public MessageController(MessageService messages) {
        this.messages = messages;
    }

    @GetMapping("/api/groups/{id}/messages")
    public PageResponse<MessageResponse> history(@AuthenticationPrincipal AuthUser me, @PathVariable String id,
                                                 @RequestParam(required = false) String before,
                                                 @RequestParam(required = false) String limit) {
        return messages.history(me.id(), id, before, limit);
    }
}
