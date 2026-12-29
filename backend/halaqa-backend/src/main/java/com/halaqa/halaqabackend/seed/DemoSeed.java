package com.halaqa.halaqabackend.seed;

import com.halaqa.halaqabackend.storage.FileStorage;
import com.halaqa.halaqabackend.user.PersonFactory;
import com.halaqa.halaqabackend.user.entity.Presence;
import com.halaqa.halaqabackend.user.entity.User;
import com.halaqa.halaqabackend.user.entity.UserSetting;
import com.halaqa.halaqabackend.user.repository.UserRepository;
import com.halaqa.halaqabackend.user.repository.UserSettingRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.context.annotation.Profile;
import org.springframework.core.io.ClassPathResource;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;
import org.springframework.transaction.support.TransactionTemplate;
import tools.jackson.databind.json.JsonMapper;

import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.sql.Timestamp;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.Comparator;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

// Fills an empty database with the people, groups and conversations the mockup shows, so the demo
// account sees the same screens. Runs only under the dev or demo profile and with SEED_PASSWORD set,
// and only once: if the demo account exists it does nothing. Every seeded person signs in with that password.
@Component
@Profile({"dev", "demo"})
class DemoSeed implements ApplicationRunner {

    private static final Logger log = LoggerFactory.getLogger(DemoSeed.class);

    private final String password;
    private final UserRepository users;
    private final UserSettingRepository settings;
    private final JdbcTemplate jdbc;
    private final FileStorage storage;
    private final PasswordEncoder encoder;
    private final TransactionTemplate tx;
    private final JsonMapper json;
    private final Clock clock;

    DemoSeed(@Value("${halaqa.seed-password:}") String password, UserRepository users, UserSettingRepository settings,
             JdbcTemplate jdbc, FileStorage storage, PasswordEncoder encoder,
             TransactionTemplate tx, JsonMapper json, Clock clock) {
        this.password = password;
        this.users = users;
        this.settings = settings;
        this.jdbc = jdbc;
        this.storage = storage;
        this.encoder = encoder;
        this.tx = tx;
        this.json = json;
        this.clock = clock;
    }

    static String emailOf(String key) {
        return key.substring(key.indexOf('-') + 1) + "@halaqa.edu";
    }

    @Override
    public void run(ApplicationArguments args) throws IOException {
        if (password == null || password.isBlank()) {
            return;
        }
        SeedData data;
        try (InputStream in = new ClassPathResource("seed/demo.json").getInputStream()) {
            data = json.readValue(in, SeedData.class);
        }
        if (users.count() > 0) {
            log.info("Demo data already present; seed skipped");
            return;
        }
        tx.executeWithoutResult(status -> seed(data));
        log.info("Seeded {} people and {} groups; sign in as {}", data.people().size(), data.groups().size(),
                emailOf(data.demoUser()));
    }

    private void seed(SeedData data) {
        Instant now = clock.instant();
        Map<String, String> ids = new HashMap<>();
        String hash = encoder.encode(password);

        for (SeedData.Person p : data.people()) {
            User user = new User();
            user.setName(p.deleted() ? PersonFactory.DELETED_NAME : p.name());
            user.setEmail(p.deleted() ? "deleted+" + UUID.randomUUID() + "@invalid" : emailOf(p.key()));
            user.setPasswordHash(p.deleted() ? null : hash);
            user.setTagline(p.tagline());
            user.setPresence(Presence.valueOf(p.presence()));
            if (p.deleted()) {
                user.setDeletedAt(now.minus(Duration.ofDays(3)));
            }
            users.save(user);
            UserSetting userSettings = new UserSetting();
            userSettings.setUser(user);
            settings.save(userSettings);
            ids.put(p.key(), user.getId());
        }
        users.flush();

        for (SeedData.Group g : data.groups()) {
            String id = UUID.randomUUID().toString();
            ids.put(g.key(), id);
            jdbc.update("""
                    INSERT INTO groups (id, name, course, category, type, membership_type, max_members, description, tags,
                                        cover, accent, created_at, last_active_at)
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
                    id, g.name(), g.course(), g.category(), g.type(), g.membershipType(), g.maxMembers(),
                    g.description(), g.tags().toArray(String[]::new), g.cover(), g.accent(),
                    ago(now, g.createdMinutesAgo()), ago(now, g.lastActiveMinutesAgo()));
            for (SeedData.Member m : g.members()) {
                jdbc.update("INSERT INTO group_members (group_id, user_id, role, joined_at) VALUES (?, ?, ?, ?)",
                        id, ids.get(m.key()), m.role(), ago(now, m.joinedMinutesAgo()));
            }
        }

        for (SeedData.Task t : data.tasks()) {
            jdbc.update("""
                    INSERT INTO tasks (id, group_id, title, assignee_id, status, due_at, created_by, created_at, updated_at)
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)""",
                    UUID.randomUUID().toString(), ids.get(t.group()), t.title(), ids.get(t.assignee()), t.status(),
                    Timestamp.from(now.plus(Duration.ofMinutes(t.dueInMinutes()))), ids.get(t.createdBy()),
                    ago(now, t.createdMinutesAgo()), ago(now, t.createdMinutesAgo()));
        }

        for (SeedData.FileRow f : data.files()) {
            String id = UUID.randomUUID().toString();
            String groupId = ids.get(f.group());
            ids.put(f.key(), id);
            byte[] bytes = SamplePdf.titled(f.name());
            String path = "files/" + groupId + "/" + UUID.randomUUID();
            storage.write(path, new ByteArrayInputStream(bytes));
            jdbc.update("""
                    INSERT INTO files (id, group_id, name, size_bytes, content_type, storage_path, uploaded_by, source, uploaded_at)
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)""",
                    id, groupId, f.name(), bytes.length, f.contentType(), path, ids.get(f.uploadedBy()), f.source(),
                    ago(now, f.minutesAgo()));
        }

        List<SeedData.Message> oldestFirst = data.messages().stream()
                .sorted(Comparator.comparingLong(SeedData.Message::minutesAgo).reversed())
                .toList();
        for (SeedData.Message m : oldestFirst) {
            String id = UUID.randomUUID().toString();
            ids.put(m.key(), id);
            String[] mentions = m.mentions().stream().map(k -> ids.getOrDefault(k, k)).toArray(String[]::new);
            jdbc.update("""
                    INSERT INTO messages (id, group_id, author_id, type, content, mentions, reply_to_id, file_id, created_at)
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)""",
                    id, ids.get(m.group()), ids.get(m.author()), m.type(), m.content(), mentions,
                    ids.get(m.replyTo()), ids.get(m.file()), ago(now, m.minutesAgo()));
        }

        for (SeedData.Connection c : data.connections()) {
            String a = ids.get(c.a());
            String b = ids.get(c.b());
            jdbc.update("INSERT INTO connections (user_a_id, user_b_id, created_at) VALUES (?, ?, ?)",
                    a.compareTo(b) < 0 ? a : b, a.compareTo(b) < 0 ? b : a, ago(now, c.minutesAgo()));
        }
        for (SeedData.ConnectionRequest r : data.connectionRequests()) {
            jdbc.update("INSERT INTO connection_requests (id, from_user_id, to_user_id, created_at) VALUES (?, ?, ?, ?)",
                    UUID.randomUUID().toString(), ids.get(r.from()), ids.get(r.to()), ago(now, r.minutesAgo()));
        }
        for (SeedData.JoinRequest r : data.joinRequests()) {
            jdbc.update("INSERT INTO join_requests (id, group_id, user_id, requested_at) VALUES (?, ?, ?, ?)",
                    UUID.randomUUID().toString(), ids.get(r.group()), ids.get(r.user()), ago(now, r.minutesAgo()));
        }
        for (SeedData.Notification n : data.notifications()) {
            SeedData.Group group = data.groups().stream().filter(g -> g.key().equals(n.group())).findFirst().orElse(null);
            jdbc.update("""
                    INSERT INTO notifications (id, user_id, actor_id, group_id, group_name, type, target_type, target_id,
                                               title, read, created_at, deliver_at)
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
                    UUID.randomUUID().toString(), ids.get(n.user()), ids.get(n.actor()), ids.get(n.group()),
                    group == null ? null : group.name(), n.type(), n.targetType(), ids.getOrDefault(n.targetId(), n.targetId()),
                    n.title(), n.read(), ago(now, n.minutesAgo()), ago(now, n.minutesAgo()));
        }
    }

    private static Timestamp ago(Instant now, long minutes) {
        return Timestamp.from(now.minus(Duration.ofMinutes(minutes)));
    }
}
