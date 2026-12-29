package com.halaqa.halaqabackend.auth;

import com.halaqa.halaqabackend.auth.entity.RefreshToken;
import com.halaqa.halaqabackend.auth.repository.RefreshTokenRepository;
import com.halaqa.halaqabackend.common.exception.ApiException;
import com.halaqa.halaqabackend.common.exception.UnauthorizedException;
import com.halaqa.halaqabackend.security.SessionsEnded;
import com.halaqa.halaqabackend.security.TokenHasher;
import com.halaqa.halaqabackend.user.entity.User;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.Optional;

@Service
public class RefreshTokenService {

    static final Duration REMEMBER_ME_TTL = Duration.ofDays(30);
    static final Duration SESSION_TTL = Duration.ofDays(1);
    static final Duration REUSE_GRACE = Duration.ofSeconds(30);

    private final RefreshTokenRepository tokens;
    private final ApplicationEventPublisher events;
    private final Clock clock;

    public RefreshTokenService(RefreshTokenRepository tokens, ApplicationEventPublisher events, Clock clock) {
        this.tokens = tokens;
        this.events = events;
        this.clock = clock;
    }

    public record Rotation(User user, String raw, boolean rememberMe, Instant authTime) {
    }

    @Transactional
    public String create(User user, boolean rememberMe, Instant authTime) {
        String raw = TokenHasher.randomToken();
        RefreshToken token = new RefreshToken();
        token.setUser(user);
        token.setTokenHash(TokenHasher.sha256(raw));
        token.setRememberMe(rememberMe);
        token.setAuthTime(authTime);
        token.setExpiresAt(clock.instant().plus(rememberMe ? REMEMBER_ME_TTL : SESSION_TTL));
        tokens.save(token);
        return raw;
    }

    // Every refresh swaps the token. Presenting an already-swapped token means it was
    // copied, so every session of that user ends (rotation with reuse detection). Except right after
    // the swap: a page reloaded before the answer arrived never got the new cookie and sends the old
    // one again. Not after a sign-out: then the same sign-in has no live token left.
    @Transactional(noRollbackFor = ApiException.class)
    public Rotation rotate(String raw) {
        Instant now = clock.instant();
        RefreshToken token = find(raw);
        User user = token.getUser();
        boolean justSwapped = token.getRevokedAt() != null
                && token.getRevokedAt().isAfter(now.minus(REUSE_GRACE))
                && tokens.existsByUserIdAndAuthTimeAndRevokedAtIsNull(user.getId(), token.getAuthTime());
        if (token.getRevokedAt() != null && !justSwapped) {
            tokens.revokeAll(user.getId(), now);
            throw sessionEnded();
        }
        if (token.getExpiresAt().isBefore(now) || user.isDeleted()) {
            token.setRevokedAt(now);
            throw sessionEnded();
        }
        if (!justSwapped) {
            token.setRevokedAt(now);
        }
        String next = create(user, token.isRememberMe(), token.getAuthTime());
        return new Rotation(user, next, token.isRememberMe(), token.getAuthTime());
    }

    // Who a still-valid refresh cookie belongs to, without spending it.
    @Transactional(readOnly = true)
    public Optional<User> owner(String raw) {
        if (raw == null || raw.isBlank()) {
            return Optional.empty();
        }
        Instant now = clock.instant();
        return tokens.findByTokenHash(TokenHasher.sha256(raw))
                .filter(token -> token.getRevokedAt() == null && token.getExpiresAt().isAfter(now))
                .map(RefreshToken::getUser)
                .filter(user -> !user.isDeleted());
    }

    @Transactional
    public void revoke(String raw) {
        if (raw == null) {
            return;
        }
        tokens.findByTokenHash(TokenHasher.sha256(raw))
                .filter(token -> token.getRevokedAt() == null)
                .ifPresent(token -> token.setRevokedAt(clock.instant()));
    }

    @Transactional
    public void revokeAll(String userId) {
        tokens.revokeAll(userId, clock.instant());
    }

    // Signs the user out everywhere: older access tokens stop working (tokenVersion), refresh tokens are
    // revoked, and open sockets are closed once this commits.
    @Transactional
    public void endEverySession(User user) {
        user.setTokenVersion(user.getTokenVersion() + 1);
        revokeAll(user.getId());
        events.publishEvent(new SessionsEnded(user.getId()));
    }

    private RefreshToken find(String raw) {
        if (raw == null || raw.isBlank()) {
            throw sessionEnded();
        }
        return tokens.findByTokenHash(TokenHasher.sha256(raw)).orElseThrow(RefreshTokenService::sessionEnded);
    }

    private static UnauthorizedException sessionEnded() {
        return new UnauthorizedException("Your session has ended. Sign in again.");
    }
}
