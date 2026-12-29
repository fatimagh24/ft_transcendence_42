package com.halaqa.halaqabackend.notification;

import com.halaqa.halaqabackend.group.GroupTestBase;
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
import java.util.Set;
import java.util.concurrent.BlockingQueue;
import java.util.concurrent.TimeUnit;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;

class NotificationEmitTest extends GroupTestBase {

    @Autowired
    private NotificationService notifications;

    @Test
    void aDeliveredRowIsPushedAndMailed() throws Exception {
        User sara = users.create("Sara Haddad");
        User omar = users.create("Omar Farooq");

        try (StompTestClient omars = StompTestClient.connect(port, users.bearer(omar))) {
            BlockingQueue<JsonNode> bell = omars.subscribe("/user/queue/notifications");
            notifications.emit(connection(sara), List.of(omar.getId(), sara.getId()));

            JsonNode got = bell.poll(5, TimeUnit.SECONDS);
            assertThat(got).isNotNull();
            assertThat(got.get("type").asString()).isEqualTo("CONNECTION");
            assertThat(got.get("title").asString()).isEqualTo("Sara Haddad sent you a connection request");
            assertThat(got.get("actor").get("id").asString()).isEqualTo(sara.getId());
            assertThat(got.get("target").get("type").asString()).isEqualTo("PROFILE");
            assertThat(got.get("target").get("id").asString()).isEqualTo(sara.getId());
            assertThat(got.get("time").asString()).endsWith("Z");
            assertThat(got.get("read").asBoolean()).isFalse();
            assertThat(got.get("count").isNull()).isTrue();
            assertThat(got.has("groupId")).isTrue();
        }
        verify(mail).send(eq(omar.getEmail()), eq("Sara Haddad sent you a connection request"), anyString());
        verify(mail, never()).send(eq(sara.getEmail()), anyString(), anyString());
        assertThat(rows(sara)).isZero();
        assertThat(rows(omar)).isOne();
    }

    @Test
    void aPausedRecipientGetsAHeldRowAndNoEmail() {
        User sara = users.create("Sara Haddad");
        User omar = users.create("Omar Farooq");
        jdbc.update("update user_settings set pause_until = ? where user_id = ?",
                Timestamp.from(Instant.now().plusSeconds(3600)), omar.getId());

        notifications.emit(connection(sara), List.of(omar.getId()));

        assertThat(jdbc.queryForObject("select held from notifications where user_id = ?", Boolean.class, omar.getId()))
                .isTrue();
        verify(mail, never()).send(eq(omar.getEmail()), anyString(), anyString());
    }

    @Test
    void switchesOffMeanNoRowUnlessAlwaysOnForThem() {
        User sara = users.create("Sara Haddad");
        User omar = users.create("Omar Farooq");
        User lina = users.create("Lina Saleh");
        jdbc.update("update user_settings set group_activity_in_app = false, group_activity_email = false "
                + "where user_id in (?, ?)", omar.getId(), lina.getId());
        Draft owner = new Draft(NotificationType.ROLE_CHANGED, "Sara Haddad made you the owner of Graphs", null,
                "Graphs", sara.getId(), TargetType.GROUP, "g-1");

        notifications.emit(owner, List.of(omar.getId(), lina.getId()), Set.of(omar.getId()));

        assertThat(rows(omar)).isOne();
        assertThat(rows(lina)).isZero();
    }

    @Test
    void aDeletedAccountGetsNothing() {
        User sara = users.create("Sara Haddad");
        User omar = users.create("Omar Farooq");
        jdbc.update("update users set deleted_at = now() where id = ?", omar.getId());

        notifications.emit(connection(sara), List.of(omar.getId()));

        assertThat(rows(omar)).isZero();
    }

    private Draft connection(User from) {
        return new Draft(NotificationType.CONNECTION, from.getName() + " sent you a connection request", null, null,
                from.getId(), TargetType.PROFILE, from.getId());
    }

    private int rows(User user) {
        return jdbc.queryForObject("select count(*) from notifications where user_id = ?", Integer.class, user.getId());
    }
}
