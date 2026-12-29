package com.halaqa.halaqabackend.auth;

import com.halaqa.halaqabackend.config.HalaqaProperties;
import org.junit.jupiter.api.Test;

import java.util.Base64;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class SecretCipherTest {

    private static final String KEY = Base64.getEncoder().encodeToString("0123456789abcdef0123456789abcdef".getBytes());
    private static final String OTHER_KEY = Base64.getEncoder().encodeToString("ffffffffffffffffffffffffffffffff".getBytes());

    @Test
    void roundTripsAndUsesAFreshIvEachTime() {
        SecretCipher cipher = cipher(KEY);
        byte[] secret = "a-totp-secret-20byte".getBytes();

        String first = cipher.encrypt(secret);
        String second = cipher.encrypt(secret);

        assertThat(first).isNotEqualTo(second);
        assertThat(cipher.decrypt(first)).isEqualTo(secret);
    }

    @Test
    void anotherKeyCannotDecrypt() {
        String sealed = cipher(KEY).encrypt("secret".getBytes());

        assertThatThrownBy(() -> cipher(OTHER_KEY).decrypt(sealed)).isInstanceOf(IllegalStateException.class);
    }

    @Test
    void keyMustBeThirtyTwoBytes() {
        assertThatThrownBy(() -> cipher(Base64.getEncoder().encodeToString(new byte[16]))).isInstanceOf(IllegalStateException.class);
        assertThatThrownBy(() -> cipher("not base64!")).isInstanceOf(IllegalStateException.class);
        assertThatThrownBy(() -> cipher(null)).isInstanceOf(IllegalStateException.class);
    }

    private static SecretCipher cipher(String key) {
        return new SecretCipher(new HalaqaProperties("http://x", "x@y.z", "/tmp", key, new HalaqaProperties.Jwt("s", 1)));
    }
}
