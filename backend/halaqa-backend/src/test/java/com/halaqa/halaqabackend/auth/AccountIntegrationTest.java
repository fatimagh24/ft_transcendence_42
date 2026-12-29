package com.halaqa.halaqabackend.auth;

import com.halaqa.halaqabackend.support.IntegrationTest;
import com.halaqa.halaqabackend.user.entity.User;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;

import java.util.UUID;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.containsString;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.verify;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

class AccountIntegrationTest extends IntegrationTest {

    @Test
    void emailChangeWaitsForTheLinkInTheNewInbox() throws Exception {
        User alex = users.create("Alex Chen");
        String next = "next-" + UUID.randomUUID() + "@halaqa.test";

        mvc.perform(post("/api/me/email").header(HttpHeaders.AUTHORIZATION, users.bearer(alex))
                        .contentType(MediaType.APPLICATION_JSON).content("{\"email\":\"" + next + "\"}"))
                .andExpect(status().isAccepted())
                .andExpect(jsonPath("$.pendingEmail").value(next));
        mvc.perform(get("/api/me").header(HttpHeaders.AUTHORIZATION, users.bearer(alex)))
                .andExpect(jsonPath("$.email").value(alex.getEmail()))
                .andExpect(jsonPath("$.pendingEmail").value(next));

        ArgumentCaptor<String> body = ArgumentCaptor.forClass(String.class);
        verify(mail).send(eq(next), anyString(), body.capture());
        Matcher link = Pattern.compile("(/api/me/email/confirm\\?token=\\S+)").matcher(body.getValue());
        assertThat(link.find()).isTrue();

        mvc.perform(get(link.group(1)))
                .andExpect(status().isOk())
                .andExpect(content().contentTypeCompatibleWith(MediaType.TEXT_HTML))
                .andExpect(content().string(containsString(next)));
        mvc.perform(get("/api/me").header(HttpHeaders.AUTHORIZATION, users.bearer(alex)))
                .andExpect(jsonPath("$.email").value(next))
                .andExpect(jsonPath("$.pendingEmail").isEmpty());
        mvc.perform(get(link.group(1))).andExpect(status().isBadRequest());
    }

    @Test
    void emailChangeRefusesCurrentAddress() throws Exception {
        User alex = users.create("Alex Chen");

        mvc.perform(post("/api/me/email").header(HttpHeaders.AUTHORIZATION, users.bearer(alex))
                        .contentType(MediaType.APPLICATION_JSON).content("{\"email\":\"" + alex.getEmail() + "\"}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.field").value("email"));
    }

    @Test
    void accountsListGoogleAndRefuseToRemoveTheLastWayIn() throws Exception {
        User googleOnly = users.create("Google User");
        jdbc.update("UPDATE users SET password_hash = NULL WHERE id = ?", googleOnly.getId());
        jdbc.update("INSERT INTO linked_accounts (id, user_id, provider, provider_user_id, email) VALUES (?, ?, 'google', ?, 'g@gmail.com')",
                UUID.randomUUID().toString(), googleOnly.getId(), UUID.randomUUID().toString());

        mvc.perform(get("/api/me/accounts").header(HttpHeaders.AUTHORIZATION, users.bearer(googleOnly)))
                .andExpect(jsonPath("$[0].provider").value("google"))
                .andExpect(jsonPath("$[0].connected").value(true))
                .andExpect(jsonPath("$[0].email").value("g@gmail.com"));
        mvc.perform(delete("/api/me/accounts/google").header(HttpHeaders.AUTHORIZATION, users.bearer(googleOnly)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.field").value("provider"));
        mvc.perform(delete("/api/me/accounts/github").header(HttpHeaders.AUTHORIZATION, users.bearer(googleOnly)))
                .andExpect(status().isNotFound());
    }
}
