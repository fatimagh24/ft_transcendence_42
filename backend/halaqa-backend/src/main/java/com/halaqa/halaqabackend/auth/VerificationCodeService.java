package com.halaqa.halaqabackend.auth;

import com.halaqa.halaqabackend.auth.entity.VerificationCode;
import com.halaqa.halaqabackend.auth.entity.VerificationCodeType;
import com.halaqa.halaqabackend.auth.repository.VerificationCodeRepository;
import com.halaqa.halaqabackend.common.exception.ApiException;
import com.halaqa.halaqabackend.common.exception.BadRequestException;
import com.halaqa.halaqabackend.common.exception.TooManyRequestsException;
import com.halaqa.halaqabackend.security.TokenHasher;
import com.halaqa.halaqabackend.user.entity.User;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.Optional;

@Service
public class VerificationCodeService {

    static final Duration TTL = Duration.ofMinutes(10);
    static final int MAX_SENDS_PER_TTL = 5;
    static final int MAX_ATTEMPTS = 5;

    private final VerificationCodeRepository codes;
    private final Clock clock;

    public VerificationCodeService(VerificationCodeRepository codes, Clock clock) {
        this.codes = codes;
        this.clock = clock;
    }

    /** Returns the raw 6-digit code to mail; only its hash is stored. */
    @Transactional
    public String issue(String email, VerificationCodeType type, User user) {
        Instant now = clock.instant();
        if (codes.countByEmailAndTypeAndCreatedAtAfter(email, type, now.minus(TTL)) >= MAX_SENDS_PER_TTL) {
            throw new TooManyRequestsException("Too many requests. Wait a minute before trying again.")
                    .withCode("RATE_LIMITED");
        }
        // Only the newest code works.
        codes.burnAll(email, type, now);
        String raw = TokenHasher.sixDigitCode();
        VerificationCode code = new VerificationCode();
        code.setEmail(email);
        code.setType(type);
        code.setUser(user);
        code.setCodeHash(TokenHasher.sha256(raw));
        code.setExpiresAt(now.plus(TTL));
        codes.save(code);
        return raw;
    }

    // Wrong guesses are counted even though the request fails, hence noRollbackFor.
    @Transactional(noRollbackFor = ApiException.class)
    public VerificationCode consume(String email, VerificationCodeType type, String raw) {
        Instant now = clock.instant();
        VerificationCode code = codes.findFirstByEmailAndTypeAndUsedAtIsNullOrderByCreatedAtDesc(email, type)
                .orElseThrow(VerificationCodeService::expired);
        if (code.getExpiresAt().isBefore(now)) {
            code.setUsedAt(now);
            throw expired();
        }
        if (raw == null || !TokenHasher.matches(raw.trim(), code.getCodeHash())) {
            code.setAttempts(code.getAttempts() + 1);
            if (code.getAttempts() >= MAX_ATTEMPTS) {
                code.setUsedAt(now);
            }
            throw new BadRequestException("That code isn't right. Try again.", "code").withCode("INVALID_CODE");
        }
        code.setUsedAt(now);
        return code;
    }

    /** A long random one-time token (reset token, email-change link); only its hash is stored. */
    @Transactional
    public String issueToken(String email, VerificationCodeType type, User user, Duration ttl) {
        Instant now = clock.instant();
        codes.burnAll(email, type, now);
        String raw = TokenHasher.randomToken();
        VerificationCode token = new VerificationCode();
        token.setEmail(email);
        token.setType(type);
        token.setUser(user);
        token.setCodeHash(TokenHasher.sha256(raw));
        token.setExpiresAt(now.plus(ttl));
        codes.save(token);
        return raw;
    }

    /** Marks the token used and returns it, or empty when it is unknown, used or expired. */
    @Transactional
    public Optional<VerificationCode> consumeToken(String raw, VerificationCodeType type) {
        if (raw == null || raw.isBlank()) {
            return Optional.empty();
        }
        Instant now = clock.instant();
        return codes.findByCodeHashAndType(TokenHasher.sha256(raw), type)
                .filter(token -> token.getUsedAt() == null && token.getExpiresAt().isAfter(now))
                .map(token -> {
                    token.setUsedAt(now);
                    return token;
                });
    }

    private static ApiException expired() {
        return new BadRequestException("That code has expired. Request a new one.", "code").withCode("EXPIRED_CODE");
    }
}
