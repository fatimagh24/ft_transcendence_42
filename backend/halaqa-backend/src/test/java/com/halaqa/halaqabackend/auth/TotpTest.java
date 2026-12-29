package com.halaqa.halaqabackend.auth;

import org.junit.jupiter.api.Test;

import java.nio.charset.StandardCharsets;
import java.time.Instant;

import static org.assertj.core.api.Assertions.assertThat;

class TotpTest {

    // RFC 6238 appendix B, SHA-1 key; the 8-digit expected values cut to their last 6 digits.
    private static final byte[] RFC_SECRET = "12345678901234567890".getBytes(StandardCharsets.US_ASCII);

    @Test
    void matchesRfc6238Vectors() {
        assertThat(Totp.code(RFC_SECRET, 59 / 30)).isEqualTo("287082");
        assertThat(Totp.code(RFC_SECRET, 1111111109L / 30)).isEqualTo("081804");
        assertThat(Totp.code(RFC_SECRET, 1234567890L / 30)).isEqualTo("005924");
    }

    @Test
    void acceptsOneStepOfClockDriftEitherWay() {
        Instant now = Instant.ofEpochSecond(1234567890L);
        String previous = Totp.code(RFC_SECRET, 1234567890L / 30 - 1);
        String next = Totp.code(RFC_SECRET, 1234567890L / 30 + 1);
        String tooOld = Totp.code(RFC_SECRET, 1234567890L / 30 - 2);

        assertThat(Totp.verify(RFC_SECRET, previous, now)).isTrue();
        assertThat(Totp.verify(RFC_SECRET, next, now)).isTrue();
        assertThat(Totp.verify(RFC_SECRET, tooOld, now)).isFalse();
    }

    @Test
    void rejectsAnythingButSixDigits() {
        Instant now = Instant.ofEpochSecond(59);
        assertThat(Totp.verify(RFC_SECRET, "28708", now)).isFalse();
        assertThat(Totp.verify(RFC_SECRET, "abcdef", now)).isFalse();
        assertThat(Totp.verify(RFC_SECRET, null, now)).isFalse();
    }

    @Test
    void base32MatchesAuthenticatorApps() {
        assertThat(Totp.base32(RFC_SECRET)).isEqualTo("GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ");
        assertThat(Totp.newSecret()).hasSize(20);
    }
}
