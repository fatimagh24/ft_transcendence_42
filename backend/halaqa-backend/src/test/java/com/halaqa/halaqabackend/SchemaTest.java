package com.halaqa.halaqabackend;

import com.halaqa.halaqabackend.group.entity.Group;
import com.halaqa.halaqabackend.group.entity.GroupType;
import com.halaqa.halaqabackend.user.entity.Link;
import com.halaqa.halaqabackend.user.entity.Presence;
import com.halaqa.halaqabackend.user.entity.User;
import com.halaqa.halaqabackend.user.entity.UserSetting;
import jakarta.persistence.EntityManager;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.json.JsonMapper;

import java.time.Instant;
import java.time.LocalTime;
import java.util.List;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

@SpringBootTest
@Import(TestcontainersConfiguration.class)
@Transactional
class SchemaTest {

    @Autowired
    JdbcTemplate jdbc;

    @Autowired
    EntityManager em;

    @Autowired
    JsonMapper json;

    @Test
    void userRoundTripsListsLinksAndInstant() {
        User user = new User();
        user.setName("Alex Chen");
        user.setEmail("alex@example.edu");
        user.setSkills(List.of("Java", "React"));
        user.setLinks(List.of(new Link("GitHub", "https://github.com/alex")));
        user.setDeletedAt(Instant.parse("2026-09-14T10:14:00Z"));
        em.persist(user);
        em.flush();
        em.clear();

        User loaded = em.find(User.class, user.getId());
        assertThat(loaded.getId()).hasSize(36);
        assertThat(loaded.getSkills()).containsExactly("Java", "React");
        assertThat(loaded.getLinks()).containsExactly(new Link("GitHub", "https://github.com/alex"));
        assertThat(loaded.getPresence()).isEqualTo(Presence.ONLINE);
        assertThat(loaded.getTokenVersion()).isZero();
        assertThat(loaded.getCreatedAt()).isNotNull();
        assertThat(loaded.getDeletedAt()).isEqualTo(Instant.parse("2026-09-14T10:14:00Z"));
    }

    @Test
    void emailIsUniqueWhateverTheCase() {
        insertUser("u-1", "Alex@Example.edu");

        assertThatThrownBy(() -> insertUser("u-2", "alex@example.EDU"))
                .isInstanceOf(DataIntegrityViolationException.class);
    }

    @Test
    void offlineIsNeverStored() {
        insertUser("u-1", "a@x.io");

        assertThatThrownBy(() -> jdbc.update("UPDATE users SET presence = 'OFFLINE' WHERE id = 'u-1'"))
                .isInstanceOf(DataIntegrityViolationException.class);
    }

    @Test
    void nameMustBeTwoToFiftyCharacters() {
        assertThatThrownBy(() -> jdbc.update("INSERT INTO users (id, name, email) VALUES ('u-1', 'A', 'a@x.io')"))
                .isInstanceOf(DataIntegrityViolationException.class);
    }

    @Test
    void bannerColumnIsGone() {
        Integer count = jdbc.queryForObject(
                "SELECT count(*) FROM information_schema.columns WHERE table_name = 'users' AND column_name = 'banner_url'",
                Integer.class);
        assertThat(count).isZero();
    }

    @Test
    void settingsDefaultsMatchContract() {
        insertUser("u-1", "a@x.io");
        jdbc.update("INSERT INTO user_settings (user_id) VALUES ('u-1')");

        Map<String, Object> row = jdbc.queryForMap("SELECT * FROM user_settings WHERE user_id = 'u-1'");
        assertThat(row).containsEntry("theme", "light")
                .containsEntry("time_format", "12h")
                .containsEntry("messages_mode", "mentions")
                .containsEntry("task_updates_email", false)
                .containsEntry("group_activity_email", false)
                .containsEntry("join_requests_email", true)
                .containsEntry("connections_email", true)
                .containsEntry("pause_duration", "30m")
                .containsEntry("pause_custom", "01:00")
                .containsEntry("quiet_hours_enabled", false)
                .doesNotContainKey("group_invites_in_app");
        assertThat(row.get("quiet_hours_start").toString()).isEqualTo("22:00:00");
        assertThat(row.get("quiet_hours_end").toString()).isEqualTo("07:00:00");
    }

    @Test
    void entityDefaultsMatchDatabaseDefaults() {
        User user = persistUser("a@x.io");
        UserSetting settings = new UserSetting();
        settings.setUser(user);
        em.persist(settings);
        em.flush();

        Map<String, Object> row = jdbc.queryForMap("SELECT * FROM user_settings WHERE user_id = ?", user.getId());
        assertThat(row).containsEntry("theme", "light")
                .containsEntry("time_format", "12h")
                .containsEntry("pause_duration", "30m")
                .containsEntry("task_updates_email", false)
                .containsEntry("messages_in_app", true);
        assertThat(settings.getQuietHoursStart()).isEqualTo(LocalTime.of(22, 0));
    }

    @Test
    void pauseCustomNeverAbove2359() {
        insertUser("u-1", "a@x.io");

        assertThatThrownBy(() -> jdbc.update("INSERT INTO user_settings (user_id, pause_custom) VALUES ('u-1', '24:00')"))
                .isInstanceOf(DataIntegrityViolationException.class);
    }

    @Test
    void groupStoresContractLabels() {
        insertGroup("g-1");
        Group group = em.find(Group.class, "g-1");

        assertThat(group.getType()).isEqualTo(GroupType.STUDY_GROUP);
        assertThat(group.getCourse()).isEmpty();
        assertThat(group.getDescription()).isEmpty();
        assertThat(jdbc.queryForObject("SELECT type FROM groups WHERE id = 'g-1'", String.class)).isEqualTo("Study Group");
    }

    @Test
    void categoryOutsideListIsRejected() {
        assertThatThrownBy(() -> jdbc.update("""
                INSERT INTO groups (id, name, category, type, membership_type, max_members)
                VALUES ('g-1', 'Algo', 'Cooking', 'Study Group', 'Open to Join', 10)"""))
                .isInstanceOf(DataIntegrityViolationException.class);
    }

    @Test
    void onlyOneOwnerPerGroup() {
        insertUser("u-1", "a@x.io");
        insertUser("u-2", "b@x.io");
        insertGroup("g-1");
        jdbc.update("INSERT INTO group_members (group_id, user_id, role) VALUES ('g-1', 'u-1', 'OWNER')");

        assertThatThrownBy(() -> jdbc.update("INSERT INTO group_members (group_id, user_id, role) VALUES ('g-1', 'u-2', 'OWNER')"))
                .isInstanceOf(DataIntegrityViolationException.class);
    }

    @Test
    void pinsHaveTwoSlots() {
        insertUser("u-1", "a@x.io");
        insertGroup("g-1");
        insertGroup("g-2");
        insertGroup("g-3");
        jdbc.update("INSERT INTO user_pins (user_id, group_id, position) VALUES ('u-1', 'g-1', 0)");
        jdbc.update("INSERT INTO user_pins (user_id, group_id, position) VALUES ('u-1', 'g-2', 1)");

        assertThatThrownBy(() -> jdbc.update("INSERT INTO user_pins (user_id, group_id, position) VALUES ('u-1', 'g-3', 2)"))
                .isInstanceOf(DataIntegrityViolationException.class);
    }

    @Test
    void pinsSlotIsTakenOnce() {
        insertUser("u-1", "a@x.io");
        insertGroup("g-1");
        insertGroup("g-2");
        jdbc.update("INSERT INTO user_pins (user_id, group_id, position) VALUES ('u-1', 'g-1', 0)");

        assertThatThrownBy(() -> jdbc.update("INSERT INTO user_pins (user_id, group_id, position) VALUES ('u-1', 'g-2', 0)"))
                .isInstanceOf(DataIntegrityViolationException.class);
    }

    @Test
    void deletedGroupDropsOutOfPins() {
        insertUser("u-1", "a@x.io");
        insertGroup("g-1");
        jdbc.update("INSERT INTO user_pins (user_id, group_id, position) VALUES ('u-1', 'g-1', 0)");

        jdbc.update("DELETE FROM groups WHERE id = 'g-1'");

        assertThat(jdbc.queryForObject("SELECT count(*) FROM user_pins", Integer.class)).isZero();
    }

    @Test
    void systemMessageHasNoAuthorAndNoClientId() {
        insertGroup("g-1");

        jdbc.update("INSERT INTO messages (id, group_id, type, content) VALUES ('m-1', 'g-1', 'system', 'Omar joined the group')");

        assertThat(jdbc.queryForObject("SELECT client_id FROM messages WHERE id = 'm-1'", String.class)).isNull();
    }

    @Test
    void textMessageNeedsAnAuthor() {
        insertGroup("g-1");

        assertThatThrownBy(() -> jdbc.update("INSERT INTO messages (id, group_id, type, content) VALUES ('m-1', 'g-1', 'text', 'hi')"))
                .isInstanceOf(DataIntegrityViolationException.class);
    }

    @Test
    void systemMessageCannotHaveAnAuthor() {
        insertUser("u-1", "a@x.io");
        insertGroup("g-1");

        assertThatThrownBy(() -> jdbc.update(
                "INSERT INTO messages (id, group_id, author_id, type, content) VALUES ('m-1', 'g-1', 'u-1', 'system', 'x')"))
                .isInstanceOf(DataIntegrityViolationException.class);
    }

    @Test
    void groupDeletedNotificationOutlivesItsGroup() {
        insertUser("u-1", "a@x.io");
        insertGroup("g-1");
        jdbc.update("""
                INSERT INTO notifications (id, user_id, group_id, group_name, type, title, target_type)
                VALUES ('n-1', 'u-1', 'g-1', 'Algo', 'GROUP_DELETED', 'Algo was deleted', 'GROUP')""");

        jdbc.update("DELETE FROM groups WHERE id = 'g-1'");

        Map<String, Object> row = jdbc.queryForMap("SELECT group_id, group_name FROM notifications WHERE id = 'n-1'");
        assertThat(row.get("group_id")).isNull();
        assertThat(row.get("group_name")).isEqualTo("Algo");
    }

    @Test
    void messagesRowIsOnePerGroupAndCarriesCount() {
        insertUser("u-1", "a@x.io");
        insertGroup("g-1");
        jdbc.update("""
                INSERT INTO notifications (id, user_id, group_id, type, title, target_type, count)
                VALUES ('n-1', 'u-1', 'g-1', 'MESSAGES', '1 unread message', 'WORKSPACE', 1)""");

        assertThatThrownBy(() -> jdbc.update("""
                INSERT INTO notifications (id, user_id, group_id, type, title, target_type, count)
                VALUES ('n-2', 'u-1', 'g-1', 'MESSAGES', '1 unread message', 'WORKSPACE', 1)"""))
                .isInstanceOf(DataIntegrityViolationException.class);
    }

    @Test
    void countOnlyOnMessagesRows() {
        insertUser("u-1", "a@x.io");

        assertThatThrownBy(() -> jdbc.update("""
                INSERT INTO notifications (id, user_id, type, title, target_type, count)
                VALUES ('n-1', 'u-1', 'CONNECTION', 'x', 'PROFILE', 3)"""))
                .isInstanceOf(DataIntegrityViolationException.class);
    }

    @Test
    void groupInviteTypeIsGone() {
        insertUser("u-1", "a@x.io");

        assertThatThrownBy(() -> jdbc.update("""
                INSERT INTO notifications (id, user_id, type, title, target_type)
                VALUES ('n-1', 'u-1', 'GROUP_INVITE', 'x', 'GROUP')"""))
                .isInstanceOf(DataIntegrityViolationException.class);
    }

    @Test
    void ticketCodeFollowsFormat() {
        insertUser("u-1", "a@x.io");
        jdbc.update("INSERT INTO support_requests (id, user_id, ticket_code, category, message) VALUES ('s-1', 'u-1', 'HLQ-A4F2C9', 'Bug', 'x')");

        assertThatThrownBy(() -> jdbc.update(
                "INSERT INTO support_requests (id, user_id, ticket_code, category, message) VALUES ('s-2', 'u-1', 'A4F2C', 'Bug', 'x')"))
                .isInstanceOf(DataIntegrityViolationException.class);
    }

    @Test
    void oldAiTablesAreGone() {
        Integer count = jdbc.queryForObject(
                "SELECT count(*) FROM information_schema.tables WHERE table_name IN ('assistant_messages', 'ai_usage', 'tutor_messages', 'tutor_threads', 'ai_ingest_jobs')",
                Integer.class);
        assertThat(count).isZero();
    }

    @Test
    void instantsSerializeAsUtcWithZ() {
        assertThat(json.writeValueAsString(Instant.parse("2026-09-14T10:14:00Z"))).isEqualTo("\"2026-09-14T10:14:00Z\"");
    }

    private void insertUser(String id, String email) {
        jdbc.update("INSERT INTO users (id, name, email) VALUES (?, 'Test User', ?)", id, email);
    }

    private User persistUser(String email) {
        User user = new User();
        user.setName("Test User");
        user.setEmail(email);
        em.persist(user);
        return user;
    }

    private void insertGroup(String id) {
        jdbc.update("""
                INSERT INTO groups (id, name, category, type, membership_type, max_members)
                VALUES (?, 'Algorithms', 'Computer Science', 'Study Group', 'Open to Join', 12)""", id);
    }
}
