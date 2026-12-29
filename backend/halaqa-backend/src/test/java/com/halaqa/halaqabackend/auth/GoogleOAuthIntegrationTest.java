package com.halaqa.halaqabackend.auth;

import com.halaqa.halaqabackend.support.IntegrationTest;
import com.halaqa.halaqabackend.support.TestUsers;
import com.halaqa.halaqabackend.user.entity.User;
import jakarta.servlet.http.Cookie;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.web.util.UriComponents;
import org.springframework.web.util.UriComponentsBuilder;

import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

class GoogleOAuthIntegrationTest extends IntegrationTest {

    private static final String CALLBACK = "http://localhost:5173/auth/callback";

    @Test
    void authorizeRedirectsToGoogleWithStateAndCookie() throws Exception {
        MockHttpServletResponse response = mvc.perform(get("/api/auth/oauth/google/authorize").param("intent", "login"))
                .andExpect(status().isFound())
                .andReturn().getResponse();

        UriComponents google = UriComponentsBuilder.fromUriString(response.getHeader(HttpHeaders.LOCATION)).build();
        assertThat(google.getHost()).isEqualTo("accounts.google.com");
        assertThat(google.getQueryParams().getFirst("client_id")).isEqualTo("test-client");
        assertThat(google.getQueryParams().getFirst("redirect_uri"))
                .isEqualTo("http://localhost/api/auth/oauth/google/callback");
        assertThat(google.getQueryParams().getFirst("scope")).isEqualTo("openid%20email%20profile");
        Cookie state = response.getCookie(GoogleOAuthController.STATE_COOKIE);
        assertThat(state.getValue()).isEqualTo(google.getQueryParams().getFirst("state"));
        assertThat(state.isHttpOnly()).isTrue();
        assertThat(state.getPath()).isEqualTo("/api/auth/oauth/google");
    }

    @Test
    void unknownIntentGoesBackWithAnError() throws Exception {
        mvc.perform(get("/api/auth/oauth/google/authorize").param("intent", "steal"))
                .andExpect(status().isFound())
                .andExpect(r -> assertThat(r.getResponse().getHeader(HttpHeaders.LOCATION))
                        .isEqualTo(CALLBACK + "?error=INVALID_INTENT"));
    }

    @Test
    void firstSignInCreatesAGoogleOnlyAccountAndRefreshWorks() throws Exception {
        String email = "g-" + UUID.randomUUID() + "@gmail.test";
        String subject = UUID.randomUUID().toString();
        google.accept("code-new", subject, email, true, "Layla Haddad");

        MockHttpServletResponse response = callback(start("login"), "code-new");

        assertThat(response.getHeader(HttpHeaders.LOCATION)).isEqualTo(CALLBACK);
        assertThat(google.lastForm()).containsEntry("client_secret", "test-secret")
                .containsEntry("grant_type", "authorization_code")
                .containsEntry("redirect_uri", "http://localhost/api/auth/oauth/google/callback");
        Cookie refresh = response.getCookie(RefreshCookie.NAME);
        assertThat(refresh.getValue()).isNotBlank();
        assertThat(response.getCookie(GoogleOAuthController.STATE_COOKIE).getMaxAge()).isZero();

        mvc.perform(post("/api/auth/refresh").cookie(refresh))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.token").isNotEmpty())
                .andExpect(jsonPath("$.user.name").value("Layla Haddad"))
                .andExpect(jsonPath("$.user.email").value(email))
                .andExpect(jsonPath("$.user.hasPassword").value(false));
        assertThat(jdbc.queryForObject("SELECT count(*) FROM linked_accounts WHERE provider_user_id = ?", Integer.class,
                subject)).isEqualTo(1);

        google.accept("code-again", subject, email, true, "Layla Haddad");
        assertThat(callback(start("login"), "code-again").getHeader(HttpHeaders.LOCATION)).isEqualTo(CALLBACK);
        assertThat(jdbc.queryForObject("SELECT count(*) FROM users WHERE lower(email) = ?", Integer.class, email))
                .isEqualTo(1);
    }

    @Test
    void verifiedEmailOfAnExistingAccountLinksIt() throws Exception {
        User sara = users.create("Sara Odeh");
        google.accept("code-existing", UUID.randomUUID().toString(), sara.getEmail(), true, "Sara G");

        MockHttpServletResponse response = callback(start("login"), "code-existing");

        assertThat(response.getHeader(HttpHeaders.LOCATION)).isEqualTo(CALLBACK);
        mvc.perform(post("/api/auth/refresh").cookie(response.getCookie(RefreshCookie.NAME)))
                .andExpect(jsonPath("$.user.id").value(sara.getId()))
                .andExpect(jsonPath("$.user.name").value("Sara Odeh"))
                .andExpect(jsonPath("$.user.hasPassword").value(true));
    }

    @Test
    void unverifiedEmailIsRefused() throws Exception {
        User owner = users.create("Omar Saleh");
        google.accept("code-unverified", UUID.randomUUID().toString(), owner.getEmail(), false, "Fake Omar");

        MockHttpServletResponse response = callback(start("login"), "code-unverified");

        assertThat(response.getHeader(HttpHeaders.LOCATION)).isEqualTo(CALLBACK + "?error=EMAIL_UNVERIFIED");
        assertThat(response.getCookie(RefreshCookie.NAME)).isNull();
    }

    @Test
    void stateMustMatchTheCookieAndWorksOnce() throws Exception {
        Cookie state = start("login");
        google.accept("code-state", UUID.randomUUID().toString(), "s-" + UUID.randomUUID() + "@gmail.test", true, "Sam");

        assertThat(mvc.perform(get("/api/auth/oauth/google/callback").param("state", state.getValue())
                        .param("code", "code-state"))
                .andReturn().getResponse().getHeader(HttpHeaders.LOCATION))
                .isEqualTo(CALLBACK + "?error=EXPIRED_STATE");
        assertThat(callback(state, "code-state").getHeader(HttpHeaders.LOCATION))
                .isEqualTo(CALLBACK + "?error=EXPIRED_STATE");
    }

    @Test
    void declinedAtGoogleIsCancelled() throws Exception {
        Cookie state = start("login");
        String location = mvc.perform(get("/api/auth/oauth/google/callback").cookie(state)
                        .param("state", state.getValue()).param("error", "access_denied"))
                .andReturn().getResponse().getHeader(HttpHeaders.LOCATION);
        assertThat(location).isEqualTo(CALLBACK + "?error=CANCELLED");
    }

    @Test
    void failedExchangeOrForeignTokenIsGoogleFailed() throws Exception {
        assertThat(callback(start("login"), "never-issued").getHeader(HttpHeaders.LOCATION))
                .isEqualTo(CALLBACK + "?error=GOOGLE_FAILED");

        google.acceptForOtherClient("code-foreign", UUID.randomUUID().toString(), "f-" + UUID.randomUUID() + "@gmail.test");
        assertThat(callback(start("login"), "code-foreign").getHeader(HttpHeaders.LOCATION))
                .isEqualTo(CALLBACK + "?error=GOOGLE_FAILED");
    }

    @Test
    void twoFactorAccountGetsAChallengeInsteadOfASession() throws Exception {
        User nour = users.create("Nour Ali");
        jdbc.update("INSERT INTO two_factor (user_id, secret, enabled) VALUES (?, 'x', true)", nour.getId());
        google.accept("code-2fa", UUID.randomUUID().toString(), nour.getEmail(), true, "Nour");

        MockHttpServletResponse response = callback(start("login"), "code-2fa");

        UriComponents target = UriComponentsBuilder.fromUriString(response.getHeader(HttpHeaders.LOCATION)).build();
        String challengeId = target.getQueryParams().getFirst("challengeId");
        assertThat(challengeId).isNotBlank();
        assertThat(response.getCookie(RefreshCookie.NAME)).isNull();
        assertThat(jdbc.queryForObject("SELECT user_id FROM login_challenges WHERE id = ?", String.class, challengeId))
                .isEqualTo(nour.getId());
    }

    @Test
    void linkNeedsASignedInBrowser() throws Exception {
        mvc.perform(get("/api/auth/oauth/google/authorize").param("intent", "link"))
                .andExpect(status().isFound())
                .andExpect(r -> assertThat(r.getResponse().getHeader(HttpHeaders.LOCATION))
                        .isEqualTo(CALLBACK + "?error=NOT_SIGNED_IN&intent=link"));
    }

    @Test
    void linkAddsTheGoogleAccountToTheSignedInUser() throws Exception {
        User hadi = users.create("Hadi Nasser");
        String googleEmail = "hadi-" + UUID.randomUUID() + "@gmail.test";
        google.accept("code-link", UUID.randomUUID().toString(), googleEmail, true, "Hadi");

        MockHttpServletResponse response = callback(start("link", signIn(hadi)), "code-link");

        assertThat(response.getHeader(HttpHeaders.LOCATION)).isEqualTo(CALLBACK + "?intent=link");
        assertThat(response.getCookie(RefreshCookie.NAME)).isNull();
        mvc.perform(get("/api/me/accounts").header(HttpHeaders.AUTHORIZATION, users.bearer(hadi)))
                .andExpect(jsonPath("$[0].provider").value("google"))
                .andExpect(jsonPath("$[0].connected").value(true))
                .andExpect(jsonPath("$[0].email").value(googleEmail));
    }

    @Test
    void googleAccountOfSomeoneElseCannotBeLinked() throws Exception {
        String subject = UUID.randomUUID().toString();
        google.accept("code-owner", subject, "o-" + UUID.randomUUID() + "@gmail.test", true, "Owner");
        callback(start("login"), "code-owner");

        User other = users.create("Rami Zaid");
        google.accept("code-steal", subject, "o2@gmail.test", true, "Owner");
        assertThat(callback(start("link", signIn(other)), "code-steal").getHeader(HttpHeaders.LOCATION))
                .isEqualTo(CALLBACK + "?error=ALREADY_LINKED&intent=link");
    }

    private Cookie signIn(User user) throws Exception {
        return mvc.perform(post("/api/auth/login").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"email\":\"" + user.getEmail() + "\",\"password\":\"" + TestUsers.PASSWORD + "\"}"))
                .andExpect(status().isOk())
                .andReturn().getResponse().getCookie(RefreshCookie.NAME);
    }

    private Cookie start(String intent, Cookie... cookies) throws Exception {
        var request = get("/api/auth/oauth/google/authorize").param("intent", intent);
        if (cookies.length > 0) {
            request.cookie(cookies);
        }
        Cookie state = mvc.perform(request).andExpect(status().isFound())
                .andReturn().getResponse().getCookie(GoogleOAuthController.STATE_COOKIE);
        assertThat(state).isNotNull();
        return state;
    }

    private MockHttpServletResponse callback(Cookie state, String code) throws Exception {
        return mvc.perform(get("/api/auth/oauth/google/callback").cookie(state)
                        .param("state", state.getValue()).param("code", code))
                .andExpect(status().isFound())
                .andReturn().getResponse();
    }
}
