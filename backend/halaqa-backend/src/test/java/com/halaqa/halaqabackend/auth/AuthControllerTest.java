package com.halaqa.halaqabackend.auth;

import com.halaqa.halaqabackend.auth.dto.AuthResponse;
import com.halaqa.halaqabackend.auth.dto.LoginRequest;
import com.halaqa.halaqabackend.auth.dto.RegisterRequest;
import com.halaqa.halaqabackend.common.exception.ConflictException;
import com.halaqa.halaqabackend.common.exception.GlobalExceptionHandler;
import com.halaqa.halaqabackend.config.AppConfig;
import com.halaqa.halaqabackend.security.AccessTokens;
import com.halaqa.halaqabackend.security.JwtService;
import com.halaqa.halaqabackend.security.SecurityConfig;
import com.halaqa.halaqabackend.security.SecurityErrorHandler;
import com.halaqa.halaqabackend.user.repository.UserRepository;
import jakarta.servlet.http.Cookie;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.WebMvcTest;
import org.springframework.context.annotation.Import;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

import static org.hamcrest.Matchers.allOf;
import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.not;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@WebMvcTest(AuthController.class)
@Import({SecurityConfig.class, SecurityErrorHandler.class, RefreshCookie.class, AppConfig.class, GlobalExceptionHandler.class})
class AuthControllerTest {

    @Autowired
    MockMvc mvc;

    @MockitoBean
    AuthService auth;

    @MockitoBean
    TwoFactorService twoFactor;

    @MockitoBean
    PasswordService passwords;

    @MockitoBean
    JwtService jwt;

    @MockitoBean
    UserRepository users;

    @MockitoBean
    AccessTokens tokens;

    private static final AuthService.Session SESSION =
            new AuthService.Session(new AuthResponse("access-token", 3600, null), "refresh-raw", true);

    @Test
    void registerAnswers204() throws Exception {
        mvc.perform(json(post("/api/auth/register"), "{\"name\":\"Alex\",\"email\":\"a@x.io\",\"password\":\"Abcdef1!\"}"))
                .andExpect(status().isNoContent());

        verify(auth).register(new RegisterRequest("Alex", "a@x.io", "Abcdef1!"));
    }

    @Test
    void registerErrorCarriesFieldAndCode() throws Exception {
        doThrow(new ConflictException("An account with this email already exists. Sign in instead.", "email").withCode("EMAIL_TAKEN"))
                .when(auth).register(any());

        mvc.perform(json(post("/api/auth/register"), "{\"name\":\"Alex\",\"email\":\"a@x.io\",\"password\":\"Abcdef1!\"}"))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.field").value("email"))
                .andExpect(jsonPath("$.code").value("EMAIL_TAKEN"));
    }

    @Test
    void sendCodeAnswers204() throws Exception {
        mvc.perform(json(post("/api/auth/verify/send"), "{\"email\":\"a@x.io\"}"))
                .andExpect(status().isNoContent());

        verify(auth).resendCode("a@x.io");
    }

    @Test
    void verifySetsRefreshCookie() throws Exception {
        when(auth.verify("a@x.io", "123456")).thenReturn(SESSION);

        mvc.perform(json(post("/api/auth/verify"), "{\"email\":\"a@x.io\",\"code\":\"123456\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.token").value("access-token"))
                .andExpect(jsonPath("$.expiresIn").value(3600))
                .andExpect(header().string(HttpHeaders.SET_COOKIE, containsString("halaqa_refresh=refresh-raw")));
    }

    @Test
    void loginRememberMeSetsThirtyDayHttpOnlyCookie() throws Exception {
        when(auth.login(new LoginRequest("a@x.io", "Abcdef1!", true))).thenReturn(SESSION);

        mvc.perform(json(post("/api/auth/login"), "{\"email\":\"a@x.io\",\"password\":\"Abcdef1!\",\"rememberMe\":true}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.token").value("access-token"))
                .andExpect(jsonPath("$.refreshToken").doesNotExist())
                .andExpect(header().string(HttpHeaders.SET_COOKIE, allOf(
                        containsString("halaqa_refresh=refresh-raw"),
                        containsString("Max-Age=2592000"),
                        containsString("Path=/api/auth"),
                        containsString("HttpOnly"),
                        containsString("Secure"),
                        containsString("SameSite=Lax"))));
    }

    @Test
    void loginWithoutRememberMeSetsSessionCookie() throws Exception {
        when(auth.login(any())).thenReturn(new AuthService.Session(new AuthResponse("t", 3600, null), "r", false));

        mvc.perform(json(post("/api/auth/login"), "{\"email\":\"a@x.io\",\"password\":\"Abcdef1!\"}"))
                .andExpect(status().isOk())
                .andExpect(header().string(HttpHeaders.SET_COOKIE, not(containsString("Max-Age"))));
    }

    @Test
    void loginWithTwoFactorReturnsChallengeAndNoCookie() throws Exception {
        when(auth.login(any())).thenReturn(new AuthService.Challenge("ch-1"));

        mvc.perform(json(post("/api/auth/login"), "{\"email\":\"a@x.io\",\"password\":\"Abcdef1!\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.twoFactorRequired").value(true))
                .andExpect(jsonPath("$.challengeId").value("ch-1"))
                .andExpect(header().doesNotExist(HttpHeaders.SET_COOKIE));
    }

    @Test
    void refreshReadsTheCookie() throws Exception {
        when(auth.refresh("refresh-raw")).thenReturn(SESSION);

        mvc.perform(post("/api/auth/refresh").cookie(new Cookie(RefreshCookie.NAME, "refresh-raw")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.token").value("access-token"));
    }

    @Test
    void refreshWithoutCookieIs204() throws Exception {
        mvc.perform(post("/api/auth/refresh")).andExpect(status().isNoContent());
    }

    @Test
    void logoutClearsTheCookie() throws Exception {
        mvc.perform(post("/api/auth/logout").cookie(new Cookie(RefreshCookie.NAME, "refresh-raw")))
                .andExpect(status().isNoContent())
                .andExpect(header().string(HttpHeaders.SET_COOKIE, allOf(containsString("halaqa_refresh="), containsString("Max-Age=0"))));

        verify(auth).logout("refresh-raw");
    }

    private static MockHttpServletRequestBuilder json(MockHttpServletRequestBuilder request, String body) {
        return request.contentType(MediaType.APPLICATION_JSON).content(body);
    }
}
