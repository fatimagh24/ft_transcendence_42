package com.halaqa.halaqabackend.notification;

import com.halaqa.halaqabackend.config.HalaqaProperties;
import com.halaqa.halaqabackend.mail.MailService;
import com.halaqa.halaqabackend.notification.repository.NotificationRepository;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.stereotype.Component;
import org.springframework.transaction.event.TransactionalEventListener;

import java.util.Collection;

// The outside world hears about a notification only once its row committed.
@Component
class NotificationDelivery {

    static final String QUEUE = "/queue/notifications";

    private final NotificationRepository notifications;
    private final SimpMessagingTemplate broker;
    private final MailService mail;
    private final String frontendUrl;

    NotificationDelivery(NotificationRepository notifications, SimpMessagingTemplate broker, MailService mail,
                         HalaqaProperties properties) {
        this.notifications = notifications;
        this.broker = broker;
        this.mail = mail;
        this.frontendUrl = properties.frontendUrl();
    }

    @TransactionalEventListener
    void delivered(NotificationService.Delivered event) {
        push(event.pushIds());
        event.emails().forEach(email -> mail.send(email.to(), email.subject(),
                email.subject() + "\n\nOpen Halaqa to see it: " + frontendUrl + "\n\n"
                        + "You can choose which emails you get in Settings, Notifications."));
    }

    void push(Collection<String> ids) {
        ids.forEach(id -> notifications.findView(id).ifPresent(n ->
                broker.convertAndSendToUser(n.getUser().getId(), QUEUE, NotificationViews.view(n))));
    }
}
