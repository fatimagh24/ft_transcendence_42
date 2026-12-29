package com.halaqa.halaqabackend.auth;

import com.halaqa.halaqabackend.common.exception.BadRequestException;

import java.util.Locale;
import java.util.regex.Pattern;

public final class Inputs {

    public static final int NAME_MIN = 2;
    public static final int NAME_MAX = 50;
    public static final int EMAIL_MAX = 254;

    // Same shape as the frontend's EMAIL_RE.
    private static final Pattern EMAIL = Pattern.compile("^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$");

    private Inputs() {
    }

    public static String email(String raw) {
        String email = raw == null ? "" : raw.trim().toLowerCase(Locale.ROOT);
        if (email.length() > EMAIL_MAX || !EMAIL.matcher(email).matches()) {
            throw new BadRequestException("Enter a valid email address.", "email");
        }
        return email;
    }

    public static String name(String raw) {
        String name = raw == null ? "" : raw.trim();
        if (name.length() < NAME_MIN) {
            throw new BadRequestException("Name must be at least " + NAME_MIN + " characters", "name");
        }
        if (name.length() > NAME_MAX) {
            throw new BadRequestException("Name must be at most " + NAME_MAX + " characters", "name");
        }
        return name;
    }
}
