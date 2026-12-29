package com.halaqa.halaqabackend.notification;

import com.halaqa.halaqabackend.notification.NotificationRules.Decision;
import com.halaqa.halaqabackend.user.entity.MessagesMode;
import com.halaqa.halaqabackend.user.entity.UserSetting;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;

import java.time.Instant;
import java.time.LocalTime;

import static com.halaqa.halaqabackend.notification.entity.NotificationType.CONNECTION;
import static com.halaqa.halaqabackend.notification.entity.NotificationType.GROUP_DELETED;
import static com.halaqa.halaqabackend.notification.entity.NotificationType.MEMBER_JOINED;
import static com.halaqa.halaqabackend.notification.entity.NotificationType.MENTION;
import static com.halaqa.halaqabackend.notification.entity.NotificationType.MESSAGES;
import static com.halaqa.halaqabackend.notification.entity.NotificationType.ROLE_CHANGED;
import static com.halaqa.halaqabackend.notification.entity.NotificationType.TASK_UPDATED;
import static org.assertj.core.api.Assertions.assertThat;

class NotificationRulesTest {

    private static final Instant NOON = Instant.parse("2026-09-14T12:00:00Z");

    private final UserSetting s = new UserSetting();

    @Test
    void defaultsDeliverBothChannels() {
        assertThat(NotificationRules.decide(s, CONNECTION, false, NOON)).isEqualTo(new Decision(true, false, true));
    }

    @Test
    void defaultTaskUpdatesAreInAppOnly() {
        assertThat(NotificationRules.decide(s, TASK_UPDATED, false, NOON)).isEqualTo(new Decision(true, false, false));
    }

    @Test
    void switchesAreIndependent() {
        s.setGroupActivityInApp(false);
        s.setGroupActivityEmail(true);
        assertThat(NotificationRules.decide(s, MEMBER_JOINED, false, NOON)).isEqualTo(new Decision(false, false, true));
        s.setGroupActivityEmail(false);
        assertThat(NotificationRules.decide(s, MEMBER_JOINED, false, NOON)).isEqualTo(Decision.NOTHING);
    }

    @ParameterizedTest
    @CsvSource({"ALL,true,true", "MENTIONS,false,true", "OFF,false,false"})
    void messagesModeGatesChat(MessagesMode mode, boolean messages, boolean mention) {
        s.setMessagesMode(mode);
        assertThat(NotificationRules.decide(s, MESSAGES, false, NOON).inApp()).isEqualTo(messages);
        assertThat(NotificationRules.decide(s, MENTION, false, NOON).inApp()).isEqualTo(mention);
    }

    @Test
    void pauseHoldsTheRowAndDropsTheEmail() {
        s.setPauseUntil(NOON.plusSeconds(60));
        assertThat(NotificationRules.decide(s, CONNECTION, false, NOON)).isEqualTo(new Decision(true, true, false));
        assertThat(NotificationRules.decide(s, CONNECTION, false, NOON.plusSeconds(60)))
                .isEqualTo(new Decision(true, false, true));
    }

    @Test
    void alwaysOnIgnoresSwitchesButNotThePause() {
        s.setGroupActivityInApp(false);
        s.setGroupActivityEmail(false);
        s.setMessagesMode(MessagesMode.OFF);
        assertThat(NotificationRules.decide(s, ROLE_CHANGED, true, NOON)).isEqualTo(new Decision(true, false, true));
        assertThat(NotificationRules.decide(s, GROUP_DELETED, NotificationRules.alwaysOn(GROUP_DELETED), NOON))
                .isEqualTo(new Decision(true, false, true));
        s.setPauseUntil(NOON.plusSeconds(60));
        assertThat(NotificationRules.decide(s, GROUP_DELETED, true, NOON)).isEqualTo(new Decision(true, true, false));
    }

    @ParameterizedTest
    @CsvSource({
            // zone, start, end, instant, quiet
            "UTC,22:00,07:00,2026-09-14T23:30:00Z,true",
            "UTC,22:00,07:00,2026-09-14T06:59:00Z,true",
            "UTC,22:00,07:00,2026-09-14T07:00:00Z,false",
            "UTC,22:00,07:00,2026-09-14T21:59:00Z,false",
            "UTC,13:00,15:00,2026-09-14T14:00:00Z,true",
            "UTC,13:00,15:00,2026-09-14T15:00:00Z,false",
            "UTC,09:00,09:00,2026-09-14T09:00:00Z,false",
            // 22:30 in Amman (UTC+3 in September) is 19:30 UTC
            "Asia/Amman,22:00,07:00,2026-09-14T19:30:00Z,true",
            "Asia/Amman,22:00,07:00,2026-09-14T04:30:00Z,false"})
    void quietHoursReadInTheUsersZone(String zone, String start, String end, Instant now, boolean quiet) {
        s.setQuietHoursEnabled(true);
        s.setTimeZone(zone);
        s.setQuietHoursStart(LocalTime.parse(start));
        s.setQuietHoursEnd(LocalTime.parse(end));
        assertThat(NotificationRules.quiet(s, now)).isEqualTo(quiet);
        assertThat(NotificationRules.decide(s, CONNECTION, false, now).held()).isEqualTo(quiet);
    }

    @Test
    void quietHoursOffMeansNoWindow() {
        s.setQuietHoursStart(LocalTime.of(0, 0));
        s.setQuietHoursEnd(LocalTime.of(23, 59));
        assertThat(NotificationRules.quiet(s, NOON)).isFalse();
    }

    @Test
    void anEmailOnlyRowIsNeverHeld() {
        s.setConnectionsInApp(false);
        s.setPauseUntil(NOON.plusSeconds(60));
        assertThat(NotificationRules.decide(s, CONNECTION, false, NOON)).isEqualTo(new Decision(false, false, false));
    }
}
