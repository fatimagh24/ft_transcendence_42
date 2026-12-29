package com.halaqa.halaqabackend.gdpr;

import com.halaqa.halaqabackend.group.GroupTestBase;
import com.halaqa.halaqabackend.support.TestUsers;
import com.halaqa.halaqabackend.user.entity.User;
import jakarta.servlet.http.Cookie;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;

import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.contains;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.verify;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

class GdprIntegrationTest extends GroupTestBase {

    private static final String PASSWORD_PROOF = "{\"password\":\"" + TestUsers.PASSWORD + "\"}";

    @Test
    void exportNeedsAProofAndHoldsTheAccountsData() throws Exception {
        User mona = users.create("Mona Fares");
        String groupId = createGroup(mona, "Export Group", OPEN, 5);
        jdbc.update("INSERT INTO messages (id, group_id, author_id, type, content, client_id) VALUES (?, ?, ?, 'text', 'hello', 'c1')",
                UUID.randomUUID().toString(), groupId, mona.getId());

        call(mona, "POST", "/api/me/export", "{}")
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.field").value("password"));
        call(mona, "POST", "/api/me/export", "{\"password\":\"Wrong1!x\"}")
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.field").value("password"));
        call(mona, "POST", "/api/me/export", "{\"totpCode\":\"123456\"}")
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.field").value("totpCode"));

        call(mona, "POST", "/api/me/export", PASSWORD_PROOF)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.user.id").value(mona.getId()))
                .andExpect(jsonPath("$.settings.messagesMode").value("mentions"))
                .andExpect(jsonPath("$.connectedAccounts[0].provider").value("google"))
                .andExpect(jsonPath("$.groups[0].id").value(groupId))
                .andExpect(jsonPath("$.messages[0].content").value("hello"))
                .andExpect(jsonPath("$.messages[0].groupName").value("Export Group"))
                .andExpect(jsonPath("$.files").isArray())
                .andExpect(jsonPath("$.connectionRequests.incoming").isArray())
                .andExpect(jsonPath("$.exportedAt").isNotEmpty());
        verify(mail).send(eq(mona.getEmail()), eq("Your Halaqa data export"), anyString());
    }

    @Test
    void googleOnlyAccountProvesItWithAnEmailCode() throws Exception {
        User sami = users.create("Sami Google");
        jdbc.update("UPDATE users SET password_hash = NULL WHERE id = ?", sami.getId());

        call(sami, "POST", "/api/me/export", PASSWORD_PROOF)
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.field").value("password"));

        call(sami, "POST", "/api/me/deletion-code")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.sentTo").value(sami.getEmail()));
        ArgumentCaptor<String> code = ArgumentCaptor.forClass(String.class);
        verify(mail).sendCode(eq(sami.getEmail()), anyString(), code.capture());

        call(sami, "DELETE", "/api/me", "{\"emailCode\":\"000000\"}")
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.field").value("emailCode"))
                .andExpect(jsonPath("$.code").value("INVALID_CODE"));
        assertThat(jdbc.queryForObject("SELECT attempts FROM verification_codes WHERE lower(email) = lower(?)",
                Integer.class, sami.getEmail())).isEqualTo(1);

        call(sami, "DELETE", "/api/me", "{\"emailCode\":\"" + code.getValue() + "\"}")
                .andExpect(status().isOk());
        assertThat(jdbc.queryForObject("SELECT deleted_at IS NOT NULL FROM users WHERE id = ?", Boolean.class,
                sami.getId())).isTrue();
    }

    @Test
    void deletionSoftDeletesAndHandsOverTheGroups() throws Exception {
        User owner = users.create("Dana Owner");
        User leader = users.create("Lina Leader");
        User early = users.create("Eli Early");
        String handed = createGroup(owner, "Handed Group", OPEN, 10);
        join(early, handed);
        join(leader, handed);
        setRole(owner, handed, leader, "LEADER");
        String noLeader = createGroup(owner, "No Leader Group", OPEN, 10);
        join(early, noLeader);
        String alone = createGroup(owner, "Alone Group", OPEN, 10);
        String visited = createGroup(early, "Visited Group", OPEN, 10);
        join(owner, visited);
        String kept = UUID.randomUUID().toString();
        jdbc.update("INSERT INTO messages (id, group_id, author_id, type, content, client_id) VALUES (?, ?, ?, 'text', 'kept', 'k1')",
                kept, handed, owner.getId());
        String refresh = mvc.perform(post("/api/auth/login").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"email\":\"" + owner.getEmail() + "\",\"password\":\"" + TestUsers.PASSWORD + "\"}"))
                .andReturn().getResponse().getCookie("halaqa_refresh").getValue();
        String bearer = users.bearer(owner);

        call(owner, "DELETE", "/api/me", PASSWORD_PROOF)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.deletedGroupIds.length()").value(1))
                .andExpect(jsonPath("$.deletedGroupIds[0]").value(alone))
                .andExpect(jsonPath("$.promoted.length()").value(2));

        assertThat(role(handed, leader)).isEqualTo("OWNER");
        assertThat(role(noLeader, early)).isEqualTo("OWNER");
        assertThat(role(visited, early)).isEqualTo("OWNER");
        assertThat(jdbc.queryForObject("SELECT count(*) FROM group_members WHERE user_id = ?", Integer.class,
                owner.getId())).isZero();
        assertThat(jdbc.queryForObject("SELECT count(*) FROM groups WHERE id = ?", Integer.class, alone)).isZero();
        assertThat(systemMessages(handed, "Lina Leader is now the owner")).isEqualTo(1);
        assertThat(systemMessages(handed, "Deleted account left the group")).isEqualTo(1);
        assertThat(jdbc.queryForObject("SELECT title FROM notifications WHERE user_id = ? AND type = 'ROLE_CHANGED' "
                + "AND group_id = ?", String.class, early.getId(), noLeader)).isEqualTo("You are now the owner of No Leader Group");

        var row = jdbc.queryForMap("SELECT name, email, password_hash, deleted_at, avatar_url FROM users WHERE id = ?",
                owner.getId());
        assertThat(row.get("name")).isEqualTo("Deleted account");
        assertThat(row.get("email")).isEqualTo("deleted+" + owner.getId() + "@invalid");
        assertThat(row.get("password_hash")).isNull();
        assertThat(row.get("deleted_at")).isNotNull();
        assertThat(jdbc.queryForObject("SELECT content FROM messages WHERE id = ?", String.class, kept))
                .isEqualTo("kept");
        verify(mail).send(eq(owner.getEmail()), eq("Your Halaqa account was deleted"), contains("Dana Owner"));

        mvc.perform(get("/api/me")
                        .header(HttpHeaders.AUTHORIZATION, bearer))
                .andExpect(status().isUnauthorized());
        mvc.perform(post("/api/auth/refresh").cookie(new Cookie("halaqa_refresh", refresh)))
                .andExpect(status().isUnauthorized());
        mvc.perform(post("/api/auth/login").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"email\":\"" + owner.getEmail() + "\",\"password\":\"" + TestUsers.PASSWORD + "\"}"))
                .andExpect(status().isBadRequest());
        mvc.perform(post("/api/auth/register").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"name\":\"Dana Again\",\"email\":\"" + owner.getEmail() + "\",\"password\":\"Abcdef1!\"}"))
                .andExpect(status().isNoContent());
    }

    private String role(String groupId, User user) {
        return jdbc.queryForObject("SELECT role FROM group_members WHERE group_id = ? AND user_id = ?", String.class,
                groupId, user.getId());
    }
}
