package com.halaqa.halaqabackend.notification;

import com.halaqa.halaqabackend.group.GroupTestBase;
import com.halaqa.halaqabackend.notification.entity.Notification;
import com.halaqa.halaqabackend.notification.repository.NotificationRepository;
import com.halaqa.halaqabackend.user.entity.User;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.transaction.support.TransactionTemplate;

import java.time.Instant;
import java.util.List;
import java.util.Set;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;

class NotificationRepositoryTest extends GroupTestBase {

    @Autowired
    private NotificationRepository notifications;

    @Autowired
    private TransactionTemplate tx;

    @Test
    void messagesRowIsBumpedInPlace() throws Exception {
        User owner = users.create("Lina Saleh");
        User sara = users.create("Sara Haddad");
        String groupId = createGroup(owner, "Algorithms study group", OPEN, 10);
        Instant first = Instant.parse("2026-09-14T10:00:00Z");
        Instant second = Instant.parse("2026-09-14T10:05:00Z");

        String id = bump(sara, owner, groupId, first, false);
        jdbc.update("update notifications set read = true where id = ?", id);
        assertThat(bump(sara, owner, groupId, second, false)).isEqualTo(id);

        List<Notification> rows = tx.execute(s -> notifications.findDelivered(sara.getId()));
        assertThat(rows).hasSize(1);
        Notification row = rows.getFirst();
        assertThat(row.getCount()).isEqualTo(2);
        assertThat(row.getTitle()).isEqualTo("2 unread messages in Algorithms study group");
        assertThat(row.isRead()).isFalse();
        assertThat(row.getDeliverAt()).isEqualTo(second);
    }

    @Test
    void heldRowsAreNotDeliveredAndReadTouchesOnlyMine() throws Exception {
        User owner = users.create("Lina Saleh");
        User sara = users.create("Sara Haddad");
        String groupId = createGroup(owner, "Graph theory", OPEN, 10);
        String saraRow = bump(sara, owner, groupId, Instant.now(), true);
        String ownerRow = bump(owner, sara, groupId, Instant.now(), false);

        List<Notification> delivered = tx.execute(s -> notifications.findDelivered(sara.getId()));
        List<String> withHeld = tx.execute(s -> notifications.findUsersWithHeld());
        assertThat(delivered).isEmpty();
        assertThat(withHeld).contains(sara.getId()).doesNotContain(owner.getId());

        tx.executeWithoutResult(s -> notifications.markRead(sara.getId(), Set.of(saraRow, ownerRow)));
        assertThat(jdbc.queryForObject("select read from notifications where id = ?", Boolean.class, ownerRow)).isFalse();
        assertThat(jdbc.queryForObject("select read from notifications where id = ?", Boolean.class, saraRow)).isTrue();
    }

    private String bump(User user, User actor, String groupId, Instant now, boolean held) {
        String groupName = jdbc.queryForObject("select name from groups where id = ?", String.class, groupId);
        return tx.execute(s -> notifications.bumpMessages(UUID.randomUUID().toString(), user.getId(), actor.getId(),
                groupId, groupName, now, held));
    }
}
