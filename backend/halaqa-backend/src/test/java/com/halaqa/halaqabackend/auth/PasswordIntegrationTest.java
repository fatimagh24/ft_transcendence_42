package com.halaqa.halaqabackend.auth;

import com.halaqa.halaqabackend.support.IntegrationTest;
import com.halaqa.halaqabackend.support.TestUsers;
import com.halaqa.halaqabackend.user.entity.User;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.ResultActions;

import java.time.Instant;

import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

class PasswordIntegrationTest extends IntegrationTest {

    private static final String NEW = "Newpass1!";

    @Test
    void changingPasswordEndsThisSessionToo() throws Exception {
        User alex = users.create("Alex Chen");
        String bearer = users.bearer(alex);

        postAs(bearer, "/api/me/password",
                "{\"currentPassword\":\"" + TestUsers.PASSWORD + "\",\"newPassword\":\"" + NEW + "\",\"confirmPassword\":\"" + NEW + "\"}")
                .andExpect(status().isNoContent());

        mvc.perform(get("/api/me").header(HttpHeaders.AUTHORIZATION, bearer)).andExpect(status().isUnauthorized());
        postJson("/api/auth/login", "{\"email\":\"" + alex.getEmail() + "\",\"password\":\"" + NEW + "\"}")
                .andExpect(status().isOk());
    }

    @Test
    void wrongCurrentPasswordNamesTheField() throws Exception {
        User alex = users.create("Alex Chen");

        postAs(users.bearer(alex), "/api/me/password",
                "{\"currentPassword\":\"Wrong1!x\",\"newPassword\":\"" + NEW + "\",\"confirmPassword\":\"" + NEW + "\"}")
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.field").value("currentPassword"));
    }

    @Test
    void setPasswordNeedsARecentSignInAnd403OtherwiseNot401() throws Exception {
        User googleOnly = users.create("Google User");
        jdbc.update("UPDATE users SET password_hash = NULL WHERE id = ?", googleOnly.getId());
        String body = "{\"newPassword\":\"" + NEW + "\",\"confirmPassword\":\"" + NEW + "\"}";

        postAs(users.bearer(googleOnly, Instant.now().minusSeconds(11 * 60)), "/api/me/password/set", body)
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.field").value("currentPassword"));
        postAs(users.bearer(googleOnly, Instant.now().minusSeconds(60)), "/api/me/password/set", body)
                .andExpect(status().isNoContent());
        mvc.perform(get("/api/me").header(HttpHeaders.AUTHORIZATION, users.bearer(googleOnly)))
                .andExpect(jsonPath("$.hasPassword").value(true));
    }

    @Test
    void forgotVerifyResetSignsInWithTheNewPassword() throws Exception {
        User alex = users.create("Alex Chen");

        postJson("/api/auth/password/forgot", "{\"email\":\"" + alex.getEmail() + "\"}")
                .andExpect(status().isOk())
                .andExpect(content().json("{}"));
        ArgumentCaptor<String> code = ArgumentCaptor.forClass(String.class);
        verify(mail).sendCode(eq(alex.getEmail()), anyString(), code.capture());

        String body = postJson("/api/auth/password/verify", "{\"email\":\"" + alex.getEmail() + "\",\"code\":\"" + code.getValue() + "\"}")
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();
        String resetToken = json.readTree(body).get("resetToken").stringValue();

        postJson("/api/auth/password/reset", "{\"resetToken\":\"" + resetToken + "\",\"newPassword\":\"weak\"}")
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.field").value("newPassword"));
        postJson("/api/auth/password/reset", "{\"resetToken\":\"" + resetToken + "\",\"newPassword\":\"" + NEW + "\"}")
                .andExpect(status().isNoContent());
        postJson("/api/auth/password/reset", "{\"resetToken\":\"" + resetToken + "\",\"newPassword\":\"" + NEW + "\"}")
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("INVALID_RESET_TOKEN"));
        postJson("/api/auth/login", "{\"email\":\"" + alex.getEmail() + "\",\"password\":\"" + NEW + "\"}")
                .andExpect(status().isOk());
    }

    @Test
    void forgotAnswersTheSameForAnUnknownAddress() throws Exception {
        postJson("/api/auth/password/forgot", "{\"email\":\"nobody-" + System.nanoTime() + "@halaqa.test\"}")
                .andExpect(status().isOk())
                .andExpect(content().json("{}"));
        verify(mail, never()).sendCode(anyString(), anyString(), anyString());
    }

    private ResultActions postAs(String bearer, String path, String body) throws Exception {
        return mvc.perform(post(path).header(HttpHeaders.AUTHORIZATION, bearer)
                .contentType(MediaType.APPLICATION_JSON).content(body));
    }

    private ResultActions postJson(String path, String body) throws Exception {
        return mvc.perform(post(path).contentType(MediaType.APPLICATION_JSON).content(body));
    }
}
