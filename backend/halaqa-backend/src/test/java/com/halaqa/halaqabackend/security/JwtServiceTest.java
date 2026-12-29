package com.halaqa.halaqabackend.security;

import com.halaqa.halaqabackend.config.HalaqaProperties;
import com.halaqa.halaqabackend.user.entity.User;
import org.junit.jupiter.api.Test;

import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class JwtServiceTest {

    private static final String SECRET = "test-secret-that-is-long-enough-for-hs256-signing";
    private static final Instant NOW = Instant.parse("2026-09-14T10:00:00Z");

    private final JwtService jwt = service(SECRET, NOW);

    @Test
    void roundTripsUserVersionAndAuthTime() {
        User user = user(3);
        Instant signedInAt = NOW.minusSeconds(600);

        JwtService.AccessClaims claims = jwt.parse(jwt.issue(user, signedInAt)).orElseThrow();

        assertThat(claims).isEqualTo(new JwtService.AccessClaims("u-1", 3, signedInAt, NOW.plusSeconds(3600)));
    }

    @Test
    void expiredTokenIsRejected() {
        String token = jwt.issue(user(0), NOW);

        assertThat(service(SECRET, NOW.plusSeconds(3601)).parse(token)).isEmpty();
    }

    @Test
    void tokenSignedWithAnotherKeyIsRejected() {
        String token = service("another-secret-that-is-also-long-enough-ok", NOW).issue(user(0), NOW);

        assertThat(jwt.parse(token)).isEmpty();
    }

    @Test
    void garbageIsRejected() {
        assertThat(jwt.parse("not.a.jwt")).isEmpty();
        assertThat(jwt.parse("")).isEmpty();
    }

    @Test
    void shortSecretFailsAtStartup() {
        assertThatThrownBy(() -> service("too-short", NOW)).isInstanceOf(IllegalStateException.class);
    }

    private static JwtService service(String secret, Instant now) {
        return new JwtService(new HalaqaProperties("http://localhost:5173", "x@y.z", "/tmp", null, new HalaqaProperties.Jwt(secret, 3600)),
                Clock.fixed(now, ZoneOffset.UTC));
    }

    private static User user(int version) {
        User user = new User();
        user.setId("u-1");
        user.setTokenVersion(version);
        return user;
    }
}
