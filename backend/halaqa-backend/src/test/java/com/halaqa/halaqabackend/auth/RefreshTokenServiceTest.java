package com.halaqa.halaqabackend.auth;

import com.halaqa.halaqabackend.auth.entity.RefreshToken;
import com.halaqa.halaqabackend.auth.repository.RefreshTokenRepository;
import com.halaqa.halaqabackend.common.exception.UnauthorizedException;
import com.halaqa.halaqabackend.security.SessionsEnded;
import com.halaqa.halaqabackend.security.TokenHasher;
import com.halaqa.halaqabackend.user.entity.User;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.context.ApplicationEventPublisher;

import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class RefreshTokenServiceTest {

    private static final Instant NOW = Instant.parse("2026-09-14T10:00:00Z");
    private static final Instant SIGNED_IN = NOW.minusSeconds(7200);

    @Mock
    RefreshTokenRepository tokens;

    @Mock
    ApplicationEventPublisher events;

    RefreshTokenService service() {
        return new RefreshTokenService(tokens, events, Clock.fixed(NOW, ZoneOffset.UTC));
    }

    @Test
    void endingEverySessionBumpsTheVersionRevokesAndTellsTheSockets() {
        User user = new User();
        user.setId("u-1");
        user.setTokenVersion(4);

        service().endEverySession(user);

        assertThat(user.getTokenVersion()).isEqualTo(5);
        verify(tokens).revokeAll("u-1", NOW);
        verify(events).publishEvent(new SessionsEnded("u-1"));
    }

    @Test
    void rememberMeLastsThirtyDaysOtherwiseOne() {
        ArgumentCaptor<RefreshToken> saved = ArgumentCaptor.forClass(RefreshToken.class);

        service().create(user(), true, SIGNED_IN);
        service().create(user(), false, SIGNED_IN);

        verify(tokens, org.mockito.Mockito.times(2)).save(saved.capture());
        assertThat(saved.getAllValues().get(0).getExpiresAt()).isEqualTo(NOW.plus(RefreshTokenService.REMEMBER_ME_TTL));
        assertThat(saved.getAllValues().get(1).getExpiresAt()).isEqualTo(NOW.plus(RefreshTokenService.SESSION_TTL));
    }

    @Test
    void rotationRevokesOldAndKeepsRememberMeAndAuthTime() {
        RefreshToken old = token("old", true, NOW.plusSeconds(60));
        when(tokens.findByTokenHash(TokenHasher.sha256("old"))).thenReturn(Optional.of(old));

        RefreshTokenService.Rotation rotation = service().rotate("old");

        assertThat(old.getRevokedAt()).isEqualTo(NOW);
        assertThat(rotation.raw()).isNotEqualTo("old");
        assertThat(rotation.rememberMe()).isTrue();
        assertThat(rotation.authTime()).isEqualTo(SIGNED_IN);
    }

    @Test
    void reusingARevokedTokenEndsEverySession() {
        RefreshToken old = token("old", false, NOW.plusSeconds(60));
        old.setRevokedAt(NOW.minusSeconds(5));
        when(tokens.findByTokenHash(TokenHasher.sha256("old"))).thenReturn(Optional.of(old));

        assertThatThrownBy(() -> service().rotate("old")).isInstanceOf(UnauthorizedException.class);
        verify(tokens).revokeAll("u-1", NOW);
        verify(tokens, never()).save(any());
    }

    @Test
    void aReloadedPageMaySendTheOldTokenAgainForAMoment() {
        RefreshToken old = token("old", false, NOW.plusSeconds(60));
        old.setRevokedAt(NOW.minusSeconds(5));
        when(tokens.findByTokenHash(TokenHasher.sha256("old"))).thenReturn(Optional.of(old));
        when(tokens.existsByUserIdAndAuthTimeAndRevokedAtIsNull("u-1", SIGNED_IN)).thenReturn(true);

        assertThat(service().rotate("old").raw()).isNotEqualTo("old");
        assertThat(old.getRevokedAt()).isEqualTo(NOW.minusSeconds(5));
        verify(tokens, never()).revokeAll(any(), any());
    }

    @Test
    void expiredTokenIsRefused() {
        when(tokens.findByTokenHash(TokenHasher.sha256("old"))).thenReturn(Optional.of(token("old", false, NOW.minusSeconds(1))));

        assertThatThrownBy(() -> service().rotate("old")).isInstanceOf(UnauthorizedException.class);
    }

    @Test
    void deletedUserCannotRefresh() {
        RefreshToken old = token("old", false, NOW.plusSeconds(60));
        old.getUser().setDeletedAt(NOW.minusSeconds(10));
        when(tokens.findByTokenHash(TokenHasher.sha256("old"))).thenReturn(Optional.of(old));

        assertThatThrownBy(() -> service().rotate("old")).isInstanceOf(UnauthorizedException.class);
    }

    @Test
    void missingOrUnknownTokenIsRefused() {
        assertThatThrownBy(() -> service().rotate(null)).isInstanceOf(UnauthorizedException.class);
        when(tokens.findByTokenHash(any())).thenReturn(Optional.empty());
        assertThatThrownBy(() -> service().rotate("nope")).isInstanceOf(UnauthorizedException.class);
    }

    @Test
    void revokeIgnoresMissingCookie() {
        service().revoke(null);

        verify(tokens, never()).findByTokenHash(any());
    }

    private static RefreshToken token(String raw, boolean rememberMe, Instant expiresAt) {
        RefreshToken token = new RefreshToken();
        token.setUser(user());
        token.setTokenHash(TokenHasher.sha256(raw));
        token.setRememberMe(rememberMe);
        token.setAuthTime(SIGNED_IN);
        token.setExpiresAt(expiresAt);
        return token;
    }

    private static User user() {
        User user = new User();
        user.setId("u-1");
        return user;
    }
}
