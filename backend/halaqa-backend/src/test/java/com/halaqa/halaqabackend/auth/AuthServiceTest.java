package com.halaqa.halaqabackend.auth;

import com.halaqa.halaqabackend.auth.dto.LoginRequest;
import com.halaqa.halaqabackend.auth.dto.RegisterRequest;
import com.halaqa.halaqabackend.auth.entity.LoginChallenge;
import com.halaqa.halaqabackend.auth.entity.PendingRegistration;
import com.halaqa.halaqabackend.auth.repository.LoginChallengeRepository;
import com.halaqa.halaqabackend.auth.repository.PendingRegistrationRepository;
import com.halaqa.halaqabackend.auth.repository.TwoFactorRepository;
import com.halaqa.halaqabackend.common.exception.BadRequestException;
import com.halaqa.halaqabackend.common.exception.ConflictException;
import com.halaqa.halaqabackend.mail.MailService;
import com.halaqa.halaqabackend.security.JwtService;
import com.halaqa.halaqabackend.user.UserViews;
import com.halaqa.halaqabackend.user.entity.User;
import com.halaqa.halaqabackend.user.entity.UserSetting;
import com.halaqa.halaqabackend.user.repository.UserRepository;
import com.halaqa.halaqabackend.user.repository.UserSettingRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.mockito.junit.jupiter.MockitoSettings;
import org.mockito.quality.Strictness;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;

import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.Optional;

import static com.halaqa.halaqabackend.auth.entity.VerificationCodeType.VERIFY_EMAIL;
import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyBoolean;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.doAnswer;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
@MockitoSettings(strictness = Strictness.LENIENT)
class AuthServiceTest {

    private static final Instant NOW = Instant.parse("2026-09-14T10:00:00Z");
    private static final String PASSWORD = "Abcdef1!";

    @Mock UserRepository users;
    @Mock UserSettingRepository settings;
    @Mock PendingRegistrationRepository pending;
    @Mock LoginChallengeRepository challenges;
    @Mock TwoFactorRepository twoFactor;
    @Mock VerificationCodeService codes;
    @Mock RefreshTokenService refreshTokens;
    @Mock JwtService jwt;
    @Mock UserViews views;
    @Mock MailService mail;

    private final PasswordEncoder encoder = new BCryptPasswordEncoder(4);
    private AuthService auth;

    @BeforeEach
    void setUp() {
        auth = new AuthService(users, settings, pending, challenges, twoFactor, codes, refreshTokens, jwt, views,
                encoder, mail, Clock.fixed(NOW, ZoneOffset.UTC));
        when(jwt.issue(any(), any())).thenReturn("access-token");
        when(jwt.ttlSeconds()).thenReturn(3600);
        when(refreshTokens.create(any(), anyBoolean(), any())).thenReturn("refresh-token");
    }


    @Test
    void registerStoresPendingSignUpAndMailsCode() {
        when(pending.findById("alex@x.io")).thenReturn(Optional.empty());
        when(codes.issue("alex@x.io", VERIFY_EMAIL, null)).thenReturn("123456");

        auth.register(new RegisterRequest(" Alex Chen ", "Alex@X.io", PASSWORD));

        ArgumentCaptor<PendingRegistration> saved = ArgumentCaptor.forClass(PendingRegistration.class);
        verify(pending).save(saved.capture());
        assertThat(saved.getValue().getEmail()).isEqualTo("alex@x.io");
        assertThat(saved.getValue().getName()).isEqualTo("Alex Chen");
        assertThat(encoder.matches(PASSWORD, saved.getValue().getPasswordHash())).isTrue();
        assertThat(saved.getValue().getExpiresAt()).isEqualTo(NOW.plus(AuthService.PENDING_REGISTRATION_TTL));
        verify(mail).sendCode(eq("alex@x.io"), anyString(), eq("123456"));
        verify(users, never()).saveAndFlush(any());
    }

    @Test
    void registerRefusesTakenEmail() {
        when(users.existsByEmail("alex@x.io")).thenReturn(true);

        assertThatThrownBy(() -> auth.register(new RegisterRequest("Alex", "alex@x.io", PASSWORD)))
                .isInstanceOf(ConflictException.class)
                .hasFieldOrPropertyWithValue("field", "email")
                .hasFieldOrPropertyWithValue("code", "EMAIL_TAKEN");
        verify(pending, never()).save(any());
    }

    @Test
    void registerValidatesNameThenEmailThenPassword() {
        assertThatThrownBy(() -> auth.register(new RegisterRequest("A", "bad", "weak")))
                .hasFieldOrPropertyWithValue("field", "name");
        assertThatThrownBy(() -> auth.register(new RegisterRequest("Al", "bad", "weak")))
                .hasFieldOrPropertyWithValue("field", "email");
        assertThatThrownBy(() -> auth.register(new RegisterRequest("Al", "a@x.io", "weak")))
                .hasFieldOrPropertyWithValue("field", "password");
    }

    @Test
    void resendIsSilentWhenNoSignUpIsWaiting() {
        when(pending.findById("a@x.io")).thenReturn(Optional.empty());

        auth.resendCode("a@x.io");

        verify(codes, never()).issue(any(), any(), any());
        verify(mail, never()).sendCode(any(), any(), any());
    }

    @Test
    void resendMailsANewCodeWhenSignUpIsWaiting() {
        when(pending.findById("a@x.io")).thenReturn(Optional.of(pendingRegistration(NOW.plusSeconds(60))));
        when(codes.issue("a@x.io", VERIFY_EMAIL, null)).thenReturn("654321");

        auth.resendCode("a@x.io");

        verify(mail).sendCode(eq("a@x.io"), anyString(), eq("654321"));
    }


    @Test
    void verifyCreatesUserWithSettingsAndStartsSession() {
        PendingRegistration registration = pendingRegistration(NOW.plusSeconds(60));
        when(pending.findById("a@x.io")).thenReturn(Optional.of(registration));

        AuthService.Session session = auth.verify("a@x.io", "123456");

        ArgumentCaptor<User> user = ArgumentCaptor.forClass(User.class);
        verify(codes).consume("a@x.io", VERIFY_EMAIL, "123456");
        verify(users).saveAndFlush(user.capture());
        assertThat(user.getValue().getName()).isEqualTo("Alex Chen");
        assertThat(user.getValue().getPasswordHash()).isEqualTo(registration.getPasswordHash());
        verify(settings).save(any(UserSetting.class));
        verify(pending).delete(registration);
        assertThat(session.body().token()).isEqualTo("access-token");
        assertThat(session.body().expiresIn()).isEqualTo(3600);
        assertThat(session.refreshToken()).isEqualTo("refresh-token");
        assertThat(session.rememberMe()).isFalse();
        verify(refreshTokens).create(user.getValue(), false, NOW);
    }

    @Test
    void verifyWithoutPendingSignUpIsExpired() {
        when(pending.findById("a@x.io")).thenReturn(Optional.empty());

        assertThatThrownBy(() -> auth.verify("a@x.io", "123456"))
                .hasFieldOrPropertyWithValue("code", "EXPIRED_CODE");
        verify(users, never()).saveAndFlush(any());
    }

    @Test
    void verifyLosesRaceToAnotherAccount() {
        when(pending.findById("a@x.io")).thenReturn(Optional.of(pendingRegistration(NOW.plusSeconds(60))));
        when(users.existsByEmail("a@x.io")).thenReturn(true);

        assertThatThrownBy(() -> auth.verify("a@x.io", "123456")).hasFieldOrPropertyWithValue("code", "EMAIL_TAKEN");
    }

    @Test
    void wrongCodeStopsVerify() {
        doAnswer(invocation -> {
            throw new BadRequestException("That code isn't right. Try again.", "code").withCode("INVALID_CODE");
        }).when(codes).consume("a@x.io", VERIFY_EMAIL, "000000");

        assertThatThrownBy(() -> auth.verify("a@x.io", "000000")).hasFieldOrPropertyWithValue("code", "INVALID_CODE");
        verify(users, never()).saveAndFlush(any());
    }


    @Test
    void loginWithRightPasswordStartsSession() {
        User user = user();
        when(users.findByEmail("alex@x.io")).thenReturn(Optional.of(user));

        AuthService.LoginResult result = auth.login(new LoginRequest(" alex@x.io ", PASSWORD, true));

        assertThat(result).isInstanceOf(AuthService.Session.class);
        assertThat(((AuthService.Session) result).rememberMe()).isTrue();
        verify(refreshTokens).create(user, true, NOW);
        verify(jwt).issue(user, NOW);
    }

    @Test
    void loginWithTwoFactorReturnsChallenge() {
        User user = user();
        when(users.findByEmail("alex@x.io")).thenReturn(Optional.of(user));
        when(twoFactor.isEnabled("u-1")).thenReturn(true);
        doAnswer(invocation -> {
            invocation.<LoginChallenge>getArgument(0).setId("ch-1");
            return null;
        }).when(challenges).save(any());

        AuthService.LoginResult result = auth.login(new LoginRequest("alex@x.io", PASSWORD, true));

        assertThat(result).isEqualTo(new AuthService.Challenge("ch-1"));
        ArgumentCaptor<LoginChallenge> saved = ArgumentCaptor.forClass(LoginChallenge.class);
        verify(challenges).save(saved.capture());
        assertThat(saved.getValue().isRememberMe()).isTrue();
        assertThat(saved.getValue().getExpiresAt()).isEqualTo(NOW.plus(AuthService.CHALLENGE_TTL));
        verify(refreshTokens, never()).create(any(), anyBoolean(), any());
    }

    @Test
    void loginRefusesWrongPassword() {
        when(users.findByEmail("alex@x.io")).thenReturn(Optional.of(user()));

        assertThatInvalidCredentials(new LoginRequest("alex@x.io", "Wrong1!x", false));
    }

    @Test
    void loginRefusesUnknownEmailTheSameWay() {
        when(users.findByEmail("nobody@x.io")).thenReturn(Optional.empty());

        assertThatInvalidCredentials(new LoginRequest("nobody@x.io", PASSWORD, false));
    }

    @Test
    void loginRefusesDeletedAccount() {
        User user = user();
        user.setDeletedAt(NOW.minusSeconds(1));
        when(users.findByEmail("alex@x.io")).thenReturn(Optional.of(user));

        assertThatInvalidCredentials(new LoginRequest("alex@x.io", PASSWORD, false));
    }

    @Test
    void loginRefusesGoogleOnlyAccount() {
        User user = user();
        user.setPasswordHash(null);
        when(users.findByEmail("alex@x.io")).thenReturn(Optional.of(user));

        assertThatInvalidCredentials(new LoginRequest("alex@x.io", PASSWORD, false));
    }


    @Test
    void refreshCarriesAuthTimeIntoTheNewToken() {
        User user = user();
        Instant signedIn = NOW.minusSeconds(5000);
        when(refreshTokens.rotate("old")).thenReturn(new RefreshTokenService.Rotation(user, "new", true, signedIn));

        AuthService.Session session = auth.refresh("old");

        verify(jwt).issue(user, signedIn);
        assertThat(session.refreshToken()).isEqualTo("new");
        assertThat(session.rememberMe()).isTrue();
    }

    @Test
    void logoutRevokesTheCookieToken() {
        auth.logout("raw");

        verify(refreshTokens).revoke("raw");
    }

    private void assertThatInvalidCredentials(LoginRequest request) {
        assertThatThrownBy(() -> auth.login(request))
                .isInstanceOf(BadRequestException.class)
                .hasFieldOrPropertyWithValue("field", "password")
                .hasFieldOrPropertyWithValue("code", "INVALID_CREDENTIALS");
        verify(refreshTokens, never()).create(any(), anyBoolean(), any());
    }

    private PendingRegistration pendingRegistration(Instant expiresAt) {
        PendingRegistration registration = new PendingRegistration();
        registration.setEmail("a@x.io");
        registration.setName("Alex Chen");
        registration.setPasswordHash(encoder.encode(PASSWORD));
        registration.setExpiresAt(expiresAt);
        return registration;
    }

    private User user() {
        User user = new User();
        user.setId("u-1");
        user.setName("Alex Chen");
        user.setEmail("alex@x.io");
        user.setPasswordHash(encoder.encode(PASSWORD));
        return user;
    }
}
