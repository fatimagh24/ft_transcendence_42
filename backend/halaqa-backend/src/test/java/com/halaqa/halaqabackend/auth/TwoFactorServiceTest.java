package com.halaqa.halaqabackend.auth;

import com.halaqa.halaqabackend.auth.dto.TwoFactorSetupResponse;
import com.halaqa.halaqabackend.auth.entity.LoginChallenge;
import com.halaqa.halaqabackend.auth.entity.RecoveryCode;
import com.halaqa.halaqabackend.auth.entity.TwoFactor;
import com.halaqa.halaqabackend.auth.repository.LoginChallengeRepository;
import com.halaqa.halaqabackend.auth.repository.RecoveryCodeRepository;
import com.halaqa.halaqabackend.auth.repository.TwoFactorRepository;
import com.halaqa.halaqabackend.common.exception.BadRequestException;
import com.halaqa.halaqabackend.common.exception.ConflictException;
import com.halaqa.halaqabackend.common.exception.GoneException;
import com.halaqa.halaqabackend.config.HalaqaProperties;
import com.halaqa.halaqabackend.user.entity.User;
import com.halaqa.halaqabackend.user.repository.UserRepository;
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
import java.util.Base64;
import java.util.List;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
@MockitoSettings(strictness = Strictness.LENIENT)
class TwoFactorServiceTest {

    private static final Instant NOW = Instant.parse("2026-09-14T10:00:00Z");
    private static final byte[] SECRET = "12345678901234567890".getBytes();

    @Mock UserRepository users;
    @Mock TwoFactorRepository twoFactors;
    @Mock RecoveryCodeRepository recoveryCodes;
    @Mock LoginChallengeRepository challenges;
    @Mock AuthService auth;
    @Mock RefreshTokenService refreshTokens;

    private final PasswordEncoder encoder = new BCryptPasswordEncoder(4);
    private final SecretCipher cipher = new SecretCipher(new HalaqaProperties("http://x", "x@y.z", "/tmp",
            Base64.getEncoder().encodeToString("0123456789abcdef0123456789abcdef".getBytes()), new HalaqaProperties.Jwt("s", 1)));
    private TwoFactorService service;
    private User user;

    @BeforeEach
    void setUp() {
        service = new TwoFactorService(users, twoFactors, recoveryCodes, challenges, cipher, encoder, auth, refreshTokens,
                Clock.fixed(NOW, ZoneOffset.UTC));
        user = new User();
        user.setId("u-1");
        user.setEmail("alex@x.io");
        when(users.findById("u-1")).thenReturn(Optional.of(user));
    }

    @Test
    void enableStoresAnEncryptedSecretAndTenHashedRecoveryCodes() {
        TwoFactorSetupResponse setup = service.enable("u-1");

        ArgumentCaptor<TwoFactor> saved = ArgumentCaptor.forClass(TwoFactor.class);
        verify(twoFactors).save(saved.capture());
        assertThat(saved.getValue().isEnabled()).isFalse();
        assertThat(Totp.base32(cipher.decrypt(saved.getValue().getSecret()))).isEqualTo(setup.secret());
        assertThat(saved.getValue().getSecret()).doesNotContain(setup.secret());
        assertThat(setup.otpauthUrl()).startsWith("otpauth://totp/Halaqa%3Aalex%40x.io?secret=" + setup.secret());
        assertThat(setup.recoveryCodes()).hasSize(10).allMatch(c -> c.matches("[A-HJ-NP-Z2-9]{8}"));
        ArgumentCaptor<RecoveryCode> codes = ArgumentCaptor.forClass(RecoveryCode.class);
        verify(recoveryCodes).deleteAllForUser("u-1");
        verify(recoveryCodes, times(10)).save(codes.capture());
        assertThat(encoder.matches(setup.recoveryCodes().get(0), codes.getAllValues().get(0).getCodeHash())).isTrue();
    }

    @Test
    void enableTwiceIs409() {
        when(twoFactors.findById("u-1")).thenReturn(Optional.of(twoFactor(true)));

        assertThatThrownBy(() -> service.enable("u-1")).isInstanceOf(ConflictException.class);
    }

    @Test
    void verifyActivatesWithAValidCode() {
        TwoFactor pending = twoFactor(false);
        when(twoFactors.findById("u-1")).thenReturn(Optional.of(pending));

        service.verify("u-1", currentCode());

        assertThat(pending.isEnabled()).isTrue();
    }

    @Test
    void verifyRejectsWrongCodeAndMissingSetup() {
        when(twoFactors.findById("u-1")).thenReturn(Optional.of(twoFactor(false)));
        assertThatThrownBy(() -> service.verify("u-1", "000000")).hasFieldOrPropertyWithValue("code", "INVALID_CODE");

        when(twoFactors.findById("u-1")).thenReturn(Optional.empty());
        assertThatThrownBy(() -> service.verify("u-1", currentCode())).hasFieldOrPropertyWithValue("field", "code");
    }

    @Test
    void disableAcceptsARecoveryCodeAndBurnsIt() {
        TwoFactor enabled = twoFactor(true);
        when(twoFactors.findById("u-1")).thenReturn(Optional.of(enabled));
        RecoveryCode code = recovery("K7M2XQ4B");
        when(recoveryCodes.findUnused("u-1")).thenReturn(List.of(recovery("AAAAAAAA"), code));

        service.disable("u-1", "k7m2-xq4b");

        assertThat(code.getUsedAt()).isEqualTo(NOW);
        verify(twoFactors).delete(enabled);
        verify(recoveryCodes).deleteAllForUser("u-1");
        verify(refreshTokens).endEverySession(user);
    }

    @Test
    void disableRejectsWrongCode() {
        when(twoFactors.findById("u-1")).thenReturn(Optional.of(twoFactor(true)));

        assertThatThrownBy(() -> service.disable("u-1", "ZZZZZZZZ")).isInstanceOf(BadRequestException.class);
        verify(twoFactors, never()).delete(any());
    }

    @Test
    void loginWithTotpStartsTheSessionAndRemembersTheChoice() {
        LoginChallenge challenge = challenge(NOW.plusSeconds(60));
        challenge.setRememberMe(true);
        when(challenges.findById("ch-1")).thenReturn(Optional.of(challenge));
        when(twoFactors.findById("u-1")).thenReturn(Optional.of(twoFactor(true)));
        AuthService.Session session = new AuthService.Session(null, "r", true);
        when(auth.startSession(user, true)).thenReturn(session);

        assertThat(service.login("ch-1", currentCode())).isSameAs(session);
        verify(challenges).delete(challenge);
    }

    @Test
    void wrongCodeCountsAndFifthAttemptEndsTheChallenge() {
        LoginChallenge challenge = challenge(NOW.plusSeconds(60));
        when(challenges.findById("ch-1")).thenReturn(Optional.of(challenge));
        when(twoFactors.findById("u-1")).thenReturn(Optional.of(twoFactor(true)));

        assertThatThrownBy(() -> service.login("ch-1", "000000")).hasFieldOrPropertyWithValue("code", "INVALID_CODE");
        assertThat(challenge.getAttempts()).isEqualTo(1);

        challenge.setAttempts(4);
        assertThatThrownBy(() -> service.login("ch-1", "000000"))
                .isInstanceOf(GoneException.class)
                .hasFieldOrPropertyWithValue("code", "EXPIRED_CHALLENGE");
        verify(challenges).delete(challenge);
    }

    @Test
    void expiredOrUnknownChallengeIs410() {
        when(challenges.findById("old")).thenReturn(Optional.of(challenge(NOW.minusSeconds(1))));
        when(challenges.findById("ghost")).thenReturn(Optional.empty());

        assertThatThrownBy(() -> service.login("old", currentCode())).isInstanceOf(GoneException.class);
        assertThatThrownBy(() -> service.login("ghost", currentCode())).isInstanceOf(GoneException.class);
        assertThatThrownBy(() -> service.login(null, currentCode())).isInstanceOf(GoneException.class);
    }

    private String currentCode() {
        return Totp.code(SECRET, NOW.getEpochSecond() / Totp.STEP_SECONDS);
    }

    private TwoFactor twoFactor(boolean enabled) {
        TwoFactor twoFactor = new TwoFactor();
        twoFactor.setUser(user);
        twoFactor.setSecret(cipher.encrypt(SECRET));
        twoFactor.setEnabled(enabled);
        return twoFactor;
    }

    private RecoveryCode recovery(String raw) {
        RecoveryCode code = new RecoveryCode();
        code.setUser(user);
        code.setCodeHash(encoder.encode(raw));
        return code;
    }

    private LoginChallenge challenge(Instant expiresAt) {
        LoginChallenge challenge = new LoginChallenge();
        challenge.setId("ch-1");
        challenge.setUser(user);
        challenge.setExpiresAt(expiresAt);
        return challenge;
    }
}
