package com.halaqa.halaqabackend.auth;

import java.nio.charset.StandardCharsets;
import com.halaqa.halaqabackend.common.exception.BadRequestException;

import java.util.regex.Pattern;

// Mirrors the frontend's PasswordStrengthMeter rule character for character (§3.4):
// a password the client accepts and the server rejects is a server bug.
public final class PasswordPolicy {

    public static final int MIN_LENGTH = 8;
    public static final int MAX_BYTES = 72;

    private static final Pattern LOWER = Pattern.compile("[a-z]");
    private static final Pattern UPPER = Pattern.compile("[A-Z]");
    private static final Pattern DIGIT = Pattern.compile("\\d");
    private static final Pattern SYMBOL = Pattern.compile("[!@#$%^&*()_+\\-=\\[\\]{};':\"\\\\|,.<>/?`~]");

    private PasswordPolicy() {
    }

    public static void check(String password, String field) {
        if (password == null || password.length() < MIN_LENGTH) {
            throw new BadRequestException("Password must be at least " + MIN_LENGTH + " characters", field);
        }
        if (password.getBytes(StandardCharsets.UTF_8).length > MAX_BYTES) {
            throw new BadRequestException("Password must be at most " + MAX_BYTES + " bytes", field);
        }
        if (!LOWER.matcher(password).find()) {
            throw new BadRequestException("Password needs at least one lowercase letter", field);
        }
        if (!UPPER.matcher(password).find()) {
            throw new BadRequestException("Password needs at least one uppercase letter", field);
        }
        if (!DIGIT.matcher(password).find()) {
            throw new BadRequestException("Password needs at least one number", field);
        }
        if (!SYMBOL.matcher(password).find()) {
            throw new BadRequestException("Password needs at least one symbol", field);
        }
    }
}
