package com.halaqa.halaqabackend.auth;

import com.halaqa.halaqabackend.auth.dto.TwoFactorSetupResponse;
import com.halaqa.halaqabackend.auth.entity.LoginChallenge;
import com.halaqa.halaqabackend.auth.entity.RecoveryCode;
import com.halaqa.halaqabackend.auth.entity.TwoFactor;
import com.halaqa.halaqabackend.auth.repository.LoginChallengeRepository;
import com.halaqa.halaqabackend.auth.repository.RecoveryCodeRepository;
import com.halaqa.halaqabackend.auth.repository.TwoFactorRepository;
import com.halaqa.halaqabackend.common.exception.ApiException;
import com.halaqa.halaqabackend.common.exception.BadRequestException;
import com.halaqa.halaqabackend.common.exception.ConflictException;
import com.halaqa.halaqabackend.common.exception.GoneException;
import com.halaqa.halaqabackend.common.exception.NotFoundException;
import com.halaqa.halaqabackend.user.entity.User;
import com.halaqa.halaqabackend.user.repository.UserRepository;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.security.SecureRandom;
import java.time.Clock;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;

@Service
public class TwoFactorService {

    static final int RECOVERY_CODES = 10;
    static final int RECOVERY_LENGTH = 8;
    // No O/0 and no I/1 (§10.1), so a code read off paper is not misread.
    static final String RECOVERY_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    static final int MAX_CHALLENGE_ATTEMPTS = 5;
    private static final SecureRandom RANDOM = new SecureRandom();

    private final UserRepository users;
    private final TwoFactorRepository twoFactors;
    private final RecoveryCodeRepository recoveryCodes;
    private final LoginChallengeRepository challenges;
    private final SecretCipher cipher;
    private final PasswordEncoder encoder;
    private final AuthService auth;
    private final RefreshTokenService refreshTokens;
    private final Clock clock;

    public TwoFactorService(UserRepository users, TwoFactorRepository twoFactors, RecoveryCodeRepository recoveryCodes,
                            LoginChallengeRepository challenges, SecretCipher cipher, PasswordEncoder encoder,
                            AuthService auth, RefreshTokenService refreshTokens, Clock clock) {
        this.users = users;
        this.twoFactors = twoFactors;
        this.recoveryCodes = recoveryCodes;
        this.challenges = challenges;
        this.cipher = cipher;
        this.encoder = encoder;
        this.auth = auth;
        this.refreshTokens = refreshTokens;
        this.clock = clock;
    }

    // Step one: a new secret and new recovery codes, not active until verify() sees a valid code.
    @Transactional
    public TwoFactorSetupResponse enable(String userId) {
        User user = active(userId);
        TwoFactor twoFactor = twoFactors.findById(userId).orElse(null);
        if (twoFactor != null && twoFactor.isEnabled()) {
            throw new ConflictException("Two-factor authentication is already on.");
        }
        if (twoFactor == null) {
            twoFactor = new TwoFactor();
            twoFactor.setUser(user);
        }
        byte[] secret = Totp.newSecret();
        twoFactor.setSecret(cipher.encrypt(secret));
        twoFactor.setEnabled(false);
        twoFactors.save(twoFactor);

        recoveryCodes.deleteAllForUser(userId);
        List<String> codes = new ArrayList<>();
        for (int i = 0; i < RECOVERY_CODES; i++) {
            String code = recoveryCode();
            codes.add(code);
            RecoveryCode row = new RecoveryCode();
            row.setUser(user);
            // BCrypt, not SHA-256: a recovery code bypasses 2FA, so a stolen table must be slow to crack.
            row.setCodeHash(encoder.encode(code));
            recoveryCodes.save(row);
        }
        String base32 = Totp.base32(secret);
        return new TwoFactorSetupResponse(base32, otpauthUrl(user.getEmail(), base32), codes);
    }

    @Transactional
    public void verify(String userId, String code) {
        TwoFactor twoFactor = twoFactors.findById(userId)
                .filter(t -> !t.isEnabled())
                .orElseThrow(() -> new BadRequestException("Start two-factor setup first.", "code"));
        if (!Totp.verify(cipher.decrypt(twoFactor.getSecret()), trim(code), clock.instant())) {
            throw invalidCode();
        }
        twoFactor.setEnabled(true);
    }

    @Transactional
    public void disable(String userId, String code) {
        User user = active(userId);
        TwoFactor twoFactor = twoFactors.findById(userId)
                .filter(TwoFactor::isEnabled)
                .orElseThrow(() -> new BadRequestException("Two-factor authentication is off.", "code"));
        if (!accepts(user, twoFactor, code)) {
            throw invalidCode();
        }
        twoFactors.delete(twoFactor);
        recoveryCodes.deleteAllForUser(userId);
        // Turning off a second factor is sensitive: every session ends and the next sign-in is password only.
        refreshTokens.endEverySession(user);
    }

    /** The code as the challenge rung of account deletion and export (§10.2): TOTP only. */
    @Transactional(readOnly = true)
    public boolean acceptsTotp(String userId, String code) {
        return twoFactors.findById(userId)
                .filter(TwoFactor::isEnabled)
                .map(t -> Totp.verify(cipher.decrypt(t.getSecret()), trim(code), clock.instant()))
                .orElse(false);
    }

    @Transactional(noRollbackFor = ApiException.class)
    public AuthService.Session login(String challengeId, String code) {
        Instant now = clock.instant();
        LoginChallenge challenge = challengeId == null ? null : challenges.findById(challengeId).orElse(null);
        if (challenge == null || challenge.getExpiresAt().isBefore(now)) {
            if (challenge != null) {
                challenges.delete(challenge);
            }
            throw expiredChallenge();
        }
        User user = challenge.getUser();
        TwoFactor twoFactor = twoFactors.findById(user.getId()).filter(TwoFactor::isEnabled).orElse(null);
        if (user.isDeleted() || twoFactor == null) {
            challenges.delete(challenge);
            throw expiredChallenge();
        }
        if (!accepts(user, twoFactor, code)) {
            challenge.setAttempts(challenge.getAttempts() + 1);
            if (challenge.getAttempts() >= MAX_CHALLENGE_ATTEMPTS) {
                challenges.delete(challenge);
                throw expiredChallenge();
            }
            throw invalidCode();
        }
        challenges.delete(challenge);
        return auth.startSession(user, challenge.isRememberMe());
    }

    // A TOTP is 6 digits; anything else is tried as a recovery code, which is burned on use.
    private boolean accepts(User user, TwoFactor twoFactor, String raw) {
        String code = trim(raw);
        if (code.matches("\\d{6}")) {
            return Totp.verify(cipher.decrypt(twoFactor.getSecret()), code, clock.instant());
        }
        String recovery = code.replaceAll("[\\s-]", "").toUpperCase(Locale.ROOT);
        if (recovery.length() != RECOVERY_LENGTH) {
            return false;
        }
        for (RecoveryCode candidate : recoveryCodes.findUnused(user.getId())) {
            if (encoder.matches(recovery, candidate.getCodeHash())) {
                candidate.setUsedAt(clock.instant());
                return true;
            }
        }
        return false;
    }

    private static String otpauthUrl(String email, String secret) {
        String label = URLEncoder.encode("Halaqa:" + email, StandardCharsets.UTF_8).replace("+", "%20");
        return "otpauth://totp/" + label + "?secret=" + secret + "&issuer=Halaqa&algorithm=SHA1&digits=6&period=30";
    }

    private static String recoveryCode() {
        StringBuilder code = new StringBuilder(RECOVERY_LENGTH);
        for (int i = 0; i < RECOVERY_LENGTH; i++) {
            code.append(RECOVERY_ALPHABET.charAt(RANDOM.nextInt(RECOVERY_ALPHABET.length())));
        }
        return code.toString();
    }

    private static String trim(String code) {
        return code == null ? "" : code.trim();
    }

    private static ApiException invalidCode() {
        return new BadRequestException("That code isn't right. Try again.", "code").withCode("INVALID_CODE");
    }

    private static ApiException expiredChallenge() {
        return new GoneException("That sign-in has expired. Start again.").withCode("EXPIRED_CHALLENGE");
    }

    private User active(String userId) {
        return users.findById(userId).filter(u -> !u.isDeleted())
                .orElseThrow(() -> new NotFoundException("User not found."));
    }
}
