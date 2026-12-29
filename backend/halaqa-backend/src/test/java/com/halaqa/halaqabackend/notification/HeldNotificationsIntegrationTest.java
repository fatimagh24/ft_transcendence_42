package com.halaqa.halaqabackend.notification;

import com.halaqa.halaqabackend.notification.entity.NotificationType;
import com.halaqa.halaqabackend.notification.entity.TargetType;
import com.halaqa.halaqabackend.support.StompTestClient;
import com.halaqa.halaqabackend.user.entity.User;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import tools.jackson.databind.JsonNode;

import java.sql.Timestamp;
import java.time.Instant;
import java.util.List;
import java.util.concurrent.BlockingQueue;
import java.util.concurrent.TimeUnit;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;

class HeldNotificationsIntegrationTest extends NotificationTestBase {

    @Autowired
    private NotificationService notifications;

    @Autowired
    private HeldNotifications held;

    @Test
    void heldRowsAppearWhenThePauseEndsAndTheEmailNeverGoes() throws Exception {
        User sara = users.create("Sara Haddad");
        User omar = users.create("Omar Farooq");
        jdbc.update("update user_settings set pause_until = ? where user_id = ?",
                Timestamp.from(Instant.now().plusSeconds(3600)), omar.getId());
        notifications.emit(new Draft(NotificationType.CONNECTION, "Sara Haddad sent you a connection request", null,
                null, sara.getId(), TargetType.PROFILE, sara.getId()), List.of(omar.getId()));

        held.run();
        call(omar, "GET", "/api/me/notifications").andExpect(jsonPath("$.length()").value(0));

        jdbc.update("update user_settings set pause_until = null where user_id = ?", omar.getId());
        try (StompTestClient omars = StompTestClient.connect(port, users.bearer(omar))) {
            BlockingQueue<JsonNode> bell = omars.subscribe("/user/queue/notifications");
            held.run();
            JsonNode got = bell.poll(5, TimeUnit.SECONDS);
            assertThat(got).isNotNull();
            assertThat(got.get("title").asString()).isEqualTo("Sara Haddad sent you a connection request");
        }

        call(omar, "GET", "/api/me/notifications")
                .andExpect(jsonPath("$.length()").value(1))
                .andExpect(jsonPath("$[0].read").value(false));
        verify(mail, never()).send(eq(omar.getEmail()), anyString(), anyString());
        held.run();
        assertThat(typed(omar, "CONNECTION")).hasSize(1);
    }

    @Test
    void quietHoursKeepHoldingUntilTheyAreOver() {
        User sara = users.create("Sara Haddad");
        User omar = users.create("Omar Farooq");
        // a window that always contains "now": from one minute ago to one minute before that, wrapping a whole day
        jdbc.update("update user_settings set quiet_hours_enabled = true, quiet_hours_start = (now() at time zone 'UTC' - interval '1 minute')::time, "
                + "quiet_hours_end = (now() at time zone 'UTC' - interval '2 minutes')::time where user_id = ?", omar.getId());
        notifications.emit(new Draft(NotificationType.CONNECTION, "held at night", null, null, sara.getId(),
                TargetType.PROFILE, sara.getId()), List.of(omar.getId()));

        held.run();
        assertThat(jdbc.queryForObject("select held from notifications where user_id = ?", Boolean.class, omar.getId()))
                .isTrue();

        jdbc.update("update user_settings set quiet_hours_enabled = false where user_id = ?", omar.getId());
        held.run();
        assertThat(jdbc.queryForObject("select held from notifications where user_id = ?", Boolean.class, omar.getId()))
                .isFalse();
    }
}
