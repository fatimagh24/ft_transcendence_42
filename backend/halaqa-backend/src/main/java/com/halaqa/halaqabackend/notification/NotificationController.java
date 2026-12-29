package com.halaqa.halaqabackend.notification;

import com.halaqa.halaqabackend.notification.dto.NotificationResponse;
import com.halaqa.halaqabackend.security.AuthUser;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import tools.jackson.databind.JsonNode;

import java.util.List;

@RestController
@RequestMapping("/api/me/notifications")
public class NotificationController {

    private final NotificationService notifications;

    public NotificationController(NotificationService notifications) {
        this.notifications = notifications;
    }

    @GetMapping
    public List<NotificationResponse> list(@AuthenticationPrincipal AuthUser me) {
        return notifications.list(me.id());
    }

    @PostMapping("/read")
    public List<NotificationResponse> read(@AuthenticationPrincipal AuthUser me, @RequestBody JsonNode body) {
        return notifications.markRead(me.id(), body);
    }

    @DeleteMapping("/{id}")
    public List<NotificationResponse> delete(@AuthenticationPrincipal AuthUser me, @PathVariable String id) {
        return notifications.delete(me.id(), id);
    }
}
