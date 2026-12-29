package com.halaqa.halaqabackend.file;

import com.halaqa.halaqabackend.config.HalaqaProperties;
import org.springframework.stereotype.Component;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.security.MessageDigest;
import java.time.Clock;
import java.time.Duration;
import java.util.Base64;

// An <img src> or <a href> cannot send a bearer token, so every file URL we hand out carries its own
// short-lived proof: exp (epoch seconds) and an HMAC over the id and exp (§9).
@Component
public class FileUrls {

    static final Duration TTL = Duration.ofMinutes(15);
    private static final String ALGORITHM = "HmacSHA256";

    private final SecretKeySpec key;
    private final Clock clock;

    public FileUrls(HalaqaProperties properties, Clock clock) {
        // Its own key, derived from JWT_SECRET: a file signature can never pass as a token signature or back.
        byte[] derived = hmac(new SecretKeySpec(properties.jwt().secret().getBytes(StandardCharsets.UTF_8), ALGORITHM),
                "halaqa-file-url-v1");
        this.key = new SecretKeySpec(derived, ALGORITHM);
        this.clock = clock;
    }

    public String url(String fileId) {
        long exp = clock.instant().plus(TTL).getEpochSecond();
        return "/api/files/" + fileId + "?exp=" + exp + "&sig=" + sign(fileId, exp);
    }

    public boolean valid(String fileId, String exp, String sig) {
        if (exp == null || sig == null) {
            return false;
        }
        long expiresAt;
        try {
            expiresAt = Long.parseLong(exp);
        } catch (NumberFormatException e) {
            return false;
        }
        boolean matches = MessageDigest.isEqual(
                sign(fileId, expiresAt).getBytes(StandardCharsets.US_ASCII), sig.getBytes(StandardCharsets.US_ASCII));
        return matches && clock.instant().getEpochSecond() <= expiresAt;
    }

    String sign(String fileId, long exp) {
        return Base64.getUrlEncoder().withoutPadding().encodeToString(hmac(key, fileId + ":" + exp));
    }

    private static byte[] hmac(SecretKeySpec key, String message) {
        try {
            Mac mac = Mac.getInstance(ALGORITHM);
            mac.init(key);
            return mac.doFinal(message.getBytes(StandardCharsets.UTF_8));
        } catch (GeneralSecurityException e) {
            throw new IllegalStateException(e);
        }
    }
}
