package com.halaqa.halaqabackend.auth;

import com.halaqa.halaqabackend.support.IntegrationTest;
import com.halaqa.halaqabackend.support.TestUsers;
import com.halaqa.halaqabackend.user.entity.User;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.ResultActions;
import tools.jackson.databind.JsonNode;

import java.io.ByteArrayOutputStream;
import java.time.Instant;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

class TwoFactorIntegrationTest extends IntegrationTest {

    @Test
    void enableVerifySignInWithTotpThenRecoveryThenDisable() throws Exception {
        User alex = users.create("Alex Chen");
        String bearer = users.bearer(alex);

        JsonNode setup = json.readTree(postAs(bearer, "/api/me/2fa/enable", "{}")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.recoveryCodes.length()").value(10))
                .andReturn().getResponse().getContentAsString());
        String secret = setup.get("secret").stringValue();
        String recovery = setup.get("recoveryCodes").get(0).stringValue();
        assertThat(jdbc.queryForObject("SELECT secret FROM two_factor WHERE user_id = ?", String.class, alex.getId()))
                .doesNotContain(secret);

        postAs(bearer, "/api/me/2fa/verify", "{\"code\":\"000000\"}").andExpect(status().isBadRequest());
        postAs(bearer, "/api/me/2fa/verify", "{\"code\":\"" + totp(secret) + "\"}").andExpect(status().isNoContent());
        mvc.perform(get("/api/me/settings").header(HttpHeaders.AUTHORIZATION, bearer))
                .andExpect(jsonPath("$.twoFactorEnabled").value(true));

        String challenge = challenge(alex);
        postJson("/api/auth/login/2fa", "{\"challengeId\":\"" + challenge + "\",\"code\":\"" + totp(secret) + "\"}")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.token").isNotEmpty())
                .andExpect(jsonPath("$.user.twoFactorEnabled").value(true));

        String second = challenge(alex);
        postJson("/api/auth/login/2fa", "{\"challengeId\":\"" + second + "\",\"code\":\"" + recovery + "\"}")
                .andExpect(status().isOk());
        String third = challenge(alex);
        postJson("/api/auth/login/2fa", "{\"challengeId\":\"" + third + "\",\"code\":\"" + recovery + "\"}")
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.field").value("code"));

        postAs(bearer, "/api/me/2fa/disable", "{\"code\":\"" + totp(secret) + "\"}").andExpect(status().isNoContent());
        postJson("/api/auth/login", "{\"email\":\"" + alex.getEmail() + "\",\"password\":\"" + TestUsers.PASSWORD + "\"}")
                .andExpect(jsonPath("$.token").isNotEmpty());
    }

    @Test
    void unknownChallengeIs410() throws Exception {
        postJson("/api/auth/login/2fa", "{\"challengeId\":\"nope\",\"code\":\"123456\"}")
                .andExpect(status().isGone())
                .andExpect(jsonPath("$.code").value("EXPIRED_CHALLENGE"));
    }

    private String challenge(User user) throws Exception {
        String body = postJson("/api/auth/login", "{\"email\":\"" + user.getEmail() + "\",\"password\":\"" + TestUsers.PASSWORD + "\"}")
                .andExpect(jsonPath("$.twoFactorRequired").value(true))
                .andReturn().getResponse().getContentAsString();
        return json.readTree(body).get("challengeId").stringValue();
    }

    private static String totp(String base32) {
        return Totp.code(decodeBase32(base32), Instant.now().getEpochSecond() / Totp.STEP_SECONDS);
    }

    private static byte[] decodeBase32(String text) {
        String alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        int buffer = 0;
        int bits = 0;
        for (char c : text.toCharArray()) {
            buffer = (buffer << 5) | alphabet.indexOf(c);
            bits += 5;
            if (bits >= 8) {
                out.write((buffer >> (bits - 8)) & 0xFF);
                bits -= 8;
            }
        }
        return out.toByteArray();
    }

    private ResultActions postAs(String bearer, String path, String body) throws Exception {
        return mvc.perform(post(path).header(HttpHeaders.AUTHORIZATION, bearer)
                .contentType(MediaType.APPLICATION_JSON).content(body));
    }

    private ResultActions postJson(String path, String body) throws Exception {
        return mvc.perform(post(path).contentType(MediaType.APPLICATION_JSON).content(body));
    }
}
