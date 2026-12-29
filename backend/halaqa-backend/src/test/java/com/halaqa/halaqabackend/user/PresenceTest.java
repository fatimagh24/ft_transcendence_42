package com.halaqa.halaqabackend.user;

import com.halaqa.halaqabackend.user.entity.Presence;
import com.halaqa.halaqabackend.user.entity.User;
import org.junit.jupiter.api.Test;

import java.time.Instant;

import static org.assertj.core.api.Assertions.assertThat;

class PresenceTest {

    private final PresenceTracker tracker = new PresenceTracker();
    private final PresenceService presence = new PresenceService(tracker);

    @Test
    void twoTabsStayOnlineUntilBothClose() {
        assertThat(tracker.connected("u-1", "s-1")).isTrue();
        assertThat(tracker.connected("u-1", "s-2")).isFalse();
        assertThat(tracker.disconnected("s-1")).isEmpty();
        assertThat(tracker.isOnline("u-1")).isTrue();
        assertThat(tracker.disconnected("s-2")).contains("u-1");
        assertThat(tracker.isOnline("u-1")).isFalse();
    }

    @Test
    void aRepeatedDisconnectCountsOnce() {
        tracker.connected("u-1", "s-1");
        tracker.connected("u-1", "s-2");

        assertThat(tracker.disconnected("s-1")).isEmpty();
        assertThat(tracker.disconnected("s-1")).isEmpty();
        assertThat(tracker.isOnline("u-1")).isTrue();
        assertThat(tracker.userOf("s-2")).contains("u-1");
        assertThat(tracker.userOf("s-1")).isEmpty();
    }

    @Test
    void othersSeeChosenStatusOnlyWhileConnected() {
        User user = user(Presence.DND);
        assertThat(presence.visible(user)).isEqualTo(Presence.OFFLINE);

        tracker.connected("u-1", "s-1");

        assertThat(presence.visible(user)).isEqualTo(Presence.DND);
    }

    @Test
    void invisibleAndDeletedReadOffline() {
        tracker.connected("u-1", "s-1");

        assertThat(presence.visible(user(Presence.INVISIBLE))).isEqualTo(Presence.OFFLINE);
        User deleted = user(Presence.ONLINE);
        deleted.setDeletedAt(Instant.now());
        assertThat(presence.visible(deleted)).isEqualTo(Presence.OFFLINE);
    }

    private static User user(Presence chosen) {
        User user = new User();
        user.setId("u-1");
        user.setPresence(chosen);
        return user;
    }
}
