package com.halaqa.halaqabackend.auth;

import com.halaqa.halaqabackend.support.IntegrationTest;
import jakarta.servlet.http.Cookie;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.test.web.servlet.ResultActions;
import tools.jackson.databind.JsonNode;

import java.util.Base64;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.endsWith;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.atLeastOnce;
import static org.mockito.Mockito.verify;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.options;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

class AuthFlowIntegrationTest extends IntegrationTest {

    private static final String PASSWORD = "Abcdef1!";

    @Test
    void signUpVerifyAndUseTheToken() throws Exception {
        String email = uniqueEmail();
        register("Alex Chen", email);
        String code = mailedCode(email);

        postJson("/api/auth/verify", "{\"email\":\"" + email + "\",\"code\":\"" + wrong(code) + "\"}")
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("INVALID_CODE"))
                .andExpect(jsonPath("$.field").value("code"));

        MvcResult verified = postJson("/api/auth/verify", "{\"email\":\"" + email + "\",\"code\":\"" + code + "\"}")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.expiresIn").value(3600))
                .andExpect(jsonPath("$.user.name").value("Alex Chen"))
                .andExpect(jsonPath("$.user.initials").value("AC"))
                .andExpect(jsonPath("$.user.email").value(email))
                .andExpect(jsonPath("$.user.hasPassword").value(true))
                .andExpect(jsonPath("$.user.twoFactorEnabled").value(false))
                .andExpect(jsonPath("$.user.presence").value("ONLINE"))
                .andExpect(jsonPath("$.user.tagline").value(""))
                .andExpect(jsonPath("$.user.pinnedGroupIds").isEmpty())
                .andExpect(jsonPath("$.user.createdAt").value(endsWith("Z")))
                .andReturn();

        assertThat(jdbc.queryForObject("SELECT count(*) FROM pending_registrations WHERE email = ?", Integer.class, email)).isZero();
        assertThat(jdbc.queryForObject("SELECT count(*) FROM user_settings s JOIN users u ON u.id = s.user_id WHERE u.email = ?",
                Integer.class, email)).isEqualTo(1);

        String token = token(verified);
        mvc.perform(get("/api/nothing-here").header(HttpHeaders.AUTHORIZATION, "Bearer " + token))
                .andExpect(status().isNotFound());
        mvc.perform(get("/api/nothing-here"))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.message").value("Sign in to continue."))
                .andExpect(jsonPath("$.field").isEmpty());
    }

    @Test
    void registeringATakenAddressIs409() throws Exception {
        String email = signedUp();

        postJson("/api/auth/register", "{\"name\":\"Other\",\"email\":\"" + email.toUpperCase() + "\",\"password\":\"" + PASSWORD + "\"}")
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("EMAIL_TAKEN"));
    }

    @Test
    void refreshRotatesAndReuseEndsEverySession() throws Exception {
        String email = signedUp();
        Cookie first = refreshCookie(login(email, true));
        Cookie otherDevice = refreshCookie(login(email, false));

        MvcResult refreshed = mvc.perform(post("/api/auth/refresh").cookie(first))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.user.email").value(email))
                .andReturn();
        Cookie second = refreshCookie(refreshed);
        assertThat(second.getValue()).isNotEqualTo(first.getValue());

        // once the newest token is signed out, nothing of that sign-in is live: the old one must be a copy
        mvc.perform(post("/api/auth/logout").cookie(second)).andExpect(status().isNoContent());
        mvc.perform(post("/api/auth/refresh").cookie(first)).andExpect(status().isUnauthorized());
        // the replay ended every session of the user, the other device included
        mvc.perform(post("/api/auth/refresh").cookie(otherDevice)).andExpect(status().isUnauthorized());
    }

    @Test
    void aPageReloadedBeforeTheAnswerMaySendTheOldCookieAgain() throws Exception {
        String email = signedUp();
        Cookie first = refreshCookie(login(email, true));
        Cookie lost = refreshCookie(mvc.perform(post("/api/auth/refresh").cookie(first))
                .andExpect(status().isOk()).andReturn());

        // the browser never stored the answer above, so it sends the first cookie again
        Cookie next = refreshCookie(mvc.perform(post("/api/auth/refresh").cookie(first))
                .andExpect(status().isOk()).andReturn());
        assertThat(next.getValue()).isNotEqualTo(first.getValue()).isNotEqualTo(lost.getValue());
        mvc.perform(post("/api/auth/refresh").cookie(next)).andExpect(status().isOk());
    }

    @Test
    void refreshKeepsTheOriginalAuthTime() throws Exception {
        String email = signedUp();
        MvcResult login = login(email, false);
        long authTime = authTime(token(login));

        MvcResult refreshed = mvc.perform(post("/api/auth/refresh").cookie(refreshCookie(login))).andReturn();

        assertThat(authTime(token(refreshed))).isEqualTo(authTime);
    }

    @Test
    void logoutRevokesTheRefreshToken() throws Exception {
        String email = signedUp();
        Cookie cookie = refreshCookie(login(email, false));

        mvc.perform(post("/api/auth/logout").cookie(cookie)).andExpect(status().isNoContent());

        mvc.perform(post("/api/auth/refresh").cookie(cookie)).andExpect(status().isUnauthorized());
    }

    @Test
    void wrongPasswordIsInvalidCredentials() throws Exception {
        String email = signedUp();

        postJson("/api/auth/login", "{\"email\":\"" + email + "\",\"password\":\"Wrong1!x\"}")
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.field").value("password"))
                .andExpect(jsonPath("$.code").value("INVALID_CREDENTIALS"));
    }

    @Test
    void bumpingTokenVersionKillsOldAccessTokens() throws Exception {
        String email = signedUp();
        String token = token(login(email, false));

        jdbc.update("UPDATE users SET token_version = token_version + 1 WHERE email = ?", email);

        mvc.perform(get("/api/nothing-here").header(HttpHeaders.AUTHORIZATION, "Bearer " + token))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void badTokenOnAPublicEndpointIsIgnored() throws Exception {
        mvc.perform(post("/api/auth/verify/send").header(HttpHeaders.AUTHORIZATION, "Bearer garbage")
                        .contentType(MediaType.APPLICATION_JSON).content("{\"email\":\"" + uniqueEmail() + "\"}"))
                .andExpect(status().isNoContent());
    }

    @Test
    void corsAllowsTheFrontendWithCredentials() throws Exception {
        mvc.perform(options("/api/auth/login")
                        .header(HttpHeaders.ORIGIN, "http://localhost:5173")
                        .header(HttpHeaders.ACCESS_CONTROL_REQUEST_METHOD, "POST"))
                .andExpect(status().isOk())
                .andExpect(header().string(HttpHeaders.ACCESS_CONTROL_ALLOW_ORIGIN, "http://localhost:5173"))
                .andExpect(header().string(HttpHeaders.ACCESS_CONTROL_ALLOW_CREDENTIALS, "true"));
    }

    @Test
    void corsRefusesAnyOtherOrigin() throws Exception {
        mvc.perform(options("/api/auth/login")
                        .header(HttpHeaders.ORIGIN, "https://evil.example")
                        .header(HttpHeaders.ACCESS_CONTROL_REQUEST_METHOD, "POST"))
                .andExpect(status().isForbidden())
                .andExpect(header().doesNotExist(HttpHeaders.ACCESS_CONTROL_ALLOW_ORIGIN));
    }

    private String signedUp() throws Exception {
        String email = uniqueEmail();
        register("Test User", email);
        postJson("/api/auth/verify", "{\"email\":\"" + email + "\",\"code\":\"" + mailedCode(email) + "\"}")
                .andExpect(status().isOk());
        return email;
    }

    private void register(String name, String email) throws Exception {
        postJson("/api/auth/register", "{\"name\":\"" + name + "\",\"email\":\"" + email + "\",\"password\":\"" + PASSWORD + "\"}")
                .andExpect(status().isNoContent());
    }

    private MvcResult login(String email, boolean rememberMe) throws Exception {
        return postJson("/api/auth/login", "{\"email\":\"" + email + "\",\"password\":\"" + PASSWORD + "\",\"rememberMe\":" + rememberMe + "}")
                .andExpect(status().isOk())
                .andReturn();
    }

    private String mailedCode(String email) {
        ArgumentCaptor<String> code = ArgumentCaptor.forClass(String.class);
        verify(mail, atLeastOnce()).sendCode(eq(email), anyString(), code.capture());
        return code.getValue();
    }

    private ResultActions postJson(String path, String body) throws Exception {
        return mvc.perform(post(path).contentType(MediaType.APPLICATION_JSON).content(body));
    }

    private String token(MvcResult result) throws Exception {
        return json.readTree(result.getResponse().getContentAsString()).get("token").asText();
    }

    private long authTime(String token) {
        String payload = new String(Base64.getUrlDecoder().decode(token.split("\\.")[1]));
        JsonNode claims = json.readTree(payload);
        return claims.get("auth_time").asLong();
    }

    private static Cookie refreshCookie(MvcResult result) {
        Cookie cookie = result.getResponse().getCookie(RefreshCookie.NAME);
        assertThat(cookie).isNotNull();
        return new Cookie(cookie.getName(), cookie.getValue());
    }

    private static String wrong(String code) {
        return code.equals("000000") ? "111111" : "000000";
    }

    private static String uniqueEmail() {
        return "user-" + UUID.randomUUID() + "@halaqa.test";
    }
}
