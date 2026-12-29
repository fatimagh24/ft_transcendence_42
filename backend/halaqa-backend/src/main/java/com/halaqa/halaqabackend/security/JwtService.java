package com.halaqa.halaqabackend.security;

import com.halaqa.halaqabackend.config.HalaqaProperties;
import com.halaqa.halaqabackend.user.entity.User;
import io.jsonwebtoken.Claims;
import io.jsonwebtoken.JwtException;
import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.security.Keys;
import org.springframework.stereotype.Service;

import javax.crypto.SecretKey;
import java.nio.charset.StandardCharsets;
import java.time.Clock;
import java.time.Instant;
import java.util.Date;
import java.util.Optional;

@Service
public class JwtService {

    static final String VERSION_CLAIM = "ver";
    static final String AUTH_TIME_CLAIM = "auth_time";

    private final SecretKey key;
    private final int ttlSeconds;
    private final Clock clock;

    public JwtService(HalaqaProperties properties, Clock clock) {
        byte[] secret = properties.jwt().secret().getBytes(StandardCharsets.UTF_8);
        if (secret.length < 32) {
            throw new IllegalStateException("JWT_SECRET must be at least 32 bytes");
        }
        this.key = Keys.hmacShaKeyFor(secret);
        this.ttlSeconds = properties.jwt().accessTtlSeconds();
        this.clock = clock;
    }

    public record AccessClaims(String userId, int tokenVersion, Instant authTime, Instant expiresAt) {
    }

    public int ttlSeconds() {
        return ttlSeconds;
    }

    // authTime is the last real sign-in, carried unchanged through every refresh (§4.2 password/set).
    public String issue(User user, Instant authTime) {
        Instant now = clock.instant();
        return Jwts.builder()
                .subject(user.getId())
                .claim(VERSION_CLAIM, user.getTokenVersion())
                .claim(AUTH_TIME_CLAIM, authTime.getEpochSecond())
                .issuedAt(Date.from(now))
                .expiration(Date.from(now.plusSeconds(ttlSeconds)))
                .signWith(key)
                .compact();
    }

    public Optional<AccessClaims> parse(String token) {
        try {
            Claims claims = Jwts.parser()
                    .verifyWith(key)
                    .clock(() -> Date.from(clock.instant()))
                    .build()
                    .parseSignedClaims(token)
                    .getPayload();
            Number version = claims.get(VERSION_CLAIM, Number.class);
            Number authTime = claims.get(AUTH_TIME_CLAIM, Number.class);
            if (claims.getSubject() == null || version == null || authTime == null) {
                return Optional.empty();
            }
            return Optional.of(new AccessClaims(claims.getSubject(), version.intValue(),
                    Instant.ofEpochSecond(authTime.longValue()), claims.getExpiration().toInstant()));
        } catch (JwtException | IllegalArgumentException e) {
            return Optional.empty();
        }
    }
}
