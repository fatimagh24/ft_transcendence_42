package com.halaqa.halaqabackend.auth;

import com.halaqa.halaqabackend.auth.dto.ChangePasswordRequest;
import com.halaqa.halaqabackend.auth.dto.SetPasswordRequest;
import com.halaqa.halaqabackend.auth.entity.VerificationCode;
import com.halaqa.halaqabackend.common.exception.BadRequestException;
import com.halaqa.halaqabackend.common.exception.ForbiddenException;
import com.halaqa.halaqabackend.common.exception.TooManyRequestsException;
import com.halaqa.halaqabackend.mail.MailService;
import com.halaqa.halaqabackend.security.AuthUser;
import com.halaqa.halaqabackend.user.entity.User;
import com.halaqa.halaqabackend.user.repository.UserRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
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

import static com.halaqa.halaqabackend.auth.entity.VerificationCodeType.RESET_PASSWORD;
import static com.halaqa.halaqabackend.auth.entity.VerificationCodeType.RESET_TOKEN;
import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
@MockitoSettings(strictness = Strictness.LENIENT)
class PasswordServiceTest {

    private static final Instant NOW = Instant.parse("2026-09-14T10:00:00Z");
    private static final String OLD = "Oldpass1!";
    private static final String NEW = "Newpass1!";

    @Mock UserRepository users;
    @Mock RefreshTokenService refreshTokens;
    @Mock VerificationCodeService codes;
    @Mock MailService mail;

    private final PasswordEncoder encoder = new BCryptPasswordEncoder(4);
    private PasswordService service;
    private User user;

    @BeforeEach
    void setUp() {
        service = new PasswordService(users, encoder, refreshTokens, codes, mail, Clock.fixed(NOW, ZoneOffset.UTC));
        user = new User();
        user.setId("u-1");
        user.setEmail("a@x.io");
        user.setPasswordHash(encoder.encode(OLD));
        when(users.findById("u-1")).thenReturn(Optional.of(user));
        when(users.findByEmail("a@x.io")).thenReturn(Optional.of(user));
    }

    @Test
    void changeEndsEverySession() {
        service.change("u-1", new ChangePasswordRequest(OLD, NEW, NEW));

        assertThat(encoder.matches(NEW, user.getPasswordHash())).isTrue();
        verify(refreshTokens).endEverySession(user);
    }

    @Test
    void changeChecksCurrentThenRuleThenDifferentThenConfirm() {
        assertField(() -> service.change("u-1", new ChangePasswordRequest("Wrong1!x", NEW, NEW)), "currentPassword");
        assertField(() -> service.change("u-1", new ChangePasswordRequest(OLD, "weak", "weak")), "newPassword");
        assertField(() -> service.change("u-1", new ChangePasswordRequest(OLD, OLD, OLD)), "newPassword");
        assertField(() -> service.change("u-1", new ChangePasswordRequest(OLD, NEW, "Other1!x")), "confirmPassword");
        verify(refreshTokens, never()).endEverySession(any());
    }

    @Test
    void changeOnGoogleOnlyAccountPointsToSet() {
        user.setPasswordHash(null);

        assertField(() -> service.change("u-1", new ChangePasswordRequest(OLD, NEW, NEW)), "currentPassword");
    }

    @Test
    void setWorksWithinTenMinutesOfSignIn() {
        user.setPasswordHash(null);

        service.set(new AuthUser("u-1", NOW.minusSeconds(599)), new SetPasswordRequest(NEW, NEW));

        assertThat(encoder.matches(NEW, user.getPasswordHash())).isTrue();
        assertThat(user.getTokenVersion()).isZero();
    }

    @Test
    void setAfterTenMinutesIs403NotA401() {
        user.setPasswordHash(null);

        assertThatThrownBy(() -> service.set(new AuthUser("u-1", NOW.minusSeconds(601)), new SetPasswordRequest(NEW, NEW)))
                .isInstanceOf(ForbiddenException.class)
                .hasFieldOrPropertyWithValue("field", "currentPassword");
    }

    @Test
    void setRefusesAccountWithPassword() {
        assertField(() -> service.set(new AuthUser("u-1", NOW), new SetPasswordRequest(NEW, NEW)), "newPassword");
    }

    @Test
    void forgotMailsACodeForAKnownAddress() {
        when(codes.issue("a@x.io", RESET_PASSWORD, user)).thenReturn("123456");

        service.forgot("A@X.io");

        verify(mail).sendCode(eq("a@x.io"), anyString(), eq("123456"));
    }

    @Test
    void forgotIsSilentForUnknownBadOrRateLimited() {
        when(users.findByEmail("nobody@x.io")).thenReturn(Optional.empty());
        service.forgot("nobody@x.io");
        service.forgot("not-an-email");
        when(codes.issue("a@x.io", RESET_PASSWORD, user)).thenThrow(new TooManyRequestsException("slow down"));
        service.forgot("a@x.io");

        verify(mail, never()).sendCode(any(), any(), any());
    }

    @Test
    void verifyResetCodeTradesTheCodeForAToken() {
        when(codes.issueToken("a@x.io", RESET_TOKEN, user, PasswordService.RESET_TOKEN_TTL)).thenReturn("reset-raw");

        assertThat(service.verifyResetCode("a@x.io", "123456")).isEqualTo("reset-raw");
        verify(codes).consume("a@x.io", RESET_PASSWORD, "123456");
    }

    @Test
    void resetSetsPasswordAndEndsSessions() {
        VerificationCode token = new VerificationCode();
        token.setUser(user);
        when(codes.consumeToken("reset-raw", RESET_TOKEN)).thenReturn(Optional.of(token));

        service.reset("reset-raw", NEW);

        assertThat(encoder.matches(NEW, user.getPasswordHash())).isTrue();
        verify(refreshTokens).endEverySession(user);
    }

    @Test
    void resetWithBadTokenOrWeakPasswordFails() {
        when(codes.consumeToken("bad", RESET_TOKEN)).thenReturn(Optional.empty());
        assertThatThrownBy(() -> service.reset("bad", NEW)).hasFieldOrPropertyWithValue("code", "INVALID_RESET_TOKEN");

        VerificationCode token = new VerificationCode();
        token.setUser(user);
        when(codes.consumeToken("good", RESET_TOKEN)).thenReturn(Optional.of(token));
        assertField(() -> service.reset("good", "weak"), "newPassword");
    }

    private static void assertField(org.assertj.core.api.ThrowableAssert.ThrowingCallable call, String field) {
        assertThatThrownBy(call).isInstanceOf(BadRequestException.class).hasFieldOrPropertyWithValue("field", field);
    }
}
