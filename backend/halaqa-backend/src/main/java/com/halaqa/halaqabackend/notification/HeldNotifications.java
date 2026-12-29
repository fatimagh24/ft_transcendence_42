package com.halaqa.halaqabackend.notification;

import com.halaqa.halaqabackend.notification.repository.NotificationRepository;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

// Checks the current settings, not the ones at hold time: ending a pause early or turning quiet
// hours off lets the rows through on the next run.
@Component
public class HeldNotifications {

    private final NotificationRepository notifications;
    private final NotificationService service;
    private final SafeRun safe;

    HeldNotifications(NotificationRepository notifications, NotificationService service, SafeRun safe) {
        this.notifications = notifications;
        this.service = service;
        this.safe = safe;
    }

    @Scheduled(fixedDelay = 60_000, initialDelay = 15_000)
    public void run() {
        for (String userId : notifications.findUsersWithHeld()) {
            safe.run("held", () -> service.releaseHeld(userId));
        }
    }
}
