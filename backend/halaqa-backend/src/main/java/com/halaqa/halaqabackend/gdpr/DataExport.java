package com.halaqa.halaqabackend.gdpr;

import com.halaqa.halaqabackend.auth.LinkedAccountService;
import com.halaqa.halaqabackend.connection.ConnectionService;
import com.halaqa.halaqabackend.gdpr.dto.ExportResponse;
import com.halaqa.halaqabackend.group.GroupService;
import com.halaqa.halaqabackend.mail.MailService;
import com.halaqa.halaqabackend.task.TaskService;
import com.halaqa.halaqabackend.user.ProfileService;
import com.halaqa.halaqabackend.user.SettingsService;
import com.halaqa.halaqabackend.user.dto.MeResponse;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Clock;

// POST /api/me/export (§10.2): what the account holds and what it wrote, as one JSON document.
@Service
public class DataExport {

    private final ProfileService profiles;
    private final SettingsService settings;
    private final LinkedAccountService accounts;
    private final GroupService groups;
    private final TaskService tasks;
    private final ConnectionService connections;
    private final JdbcTemplate jdbc;
    private final MailService mail;
    private final Clock clock;

    public DataExport(ProfileService profiles, SettingsService settings, LinkedAccountService accounts,
                      GroupService groups, TaskService tasks, ConnectionService connections, JdbcTemplate jdbc,
                      MailService mail, Clock clock) {
        this.profiles = profiles;
        this.settings = settings;
        this.accounts = accounts;
        this.groups = groups;
        this.tasks = tasks;
        this.connections = connections;
        this.jdbc = jdbc;
        this.mail = mail;
        this.clock = clock;
    }

    @Transactional(readOnly = true)
    public ExportResponse export(String userId) {
        MeResponse me = profiles.me(userId);
        ExportResponse export = new ExportResponse(
                me,
                settings.get(userId),
                accounts.list(userId),
                groups.mine(userId, null, null),
                tasks.mine(userId),
                connections.connections(userId),
                connections.requests(userId),
                jdbc.queryForList("""
                        SELECT m.id, m.group_id AS "groupId", g.name AS "groupName", m.type, m.content,
                               m.reply_to_id AS "replyToId", m.file_id AS "fileId", m.created_at AS "createdAt"
                        FROM messages m JOIN groups g ON g.id = m.group_id
                        WHERE m.author_id = ? ORDER BY m.created_at, m.id""", userId),
                jdbc.queryForList("""
                        SELECT f.id, f.group_id AS "groupId", g.name AS "groupName", f.name, f.size_bytes AS "sizeBytes",
                               f.content_type AS "contentType", f.source, f.uploaded_at AS "uploadedAt"
                        FROM files f JOIN groups g ON g.id = f.group_id
                        WHERE f.uploaded_by = ? ORDER BY f.uploaded_at, f.id""", userId),
                clock.instant());
        mail.send(me.email(), "Your Halaqa data export",
                "A copy of your Halaqa data was downloaded just now.\n\n"
                        + "If this wasn't you, change your password and turn on two-factor authentication.");
        return export;
    }
}
