package com.halaqa.halaqabackend.user;

import com.halaqa.halaqabackend.common.dto.Person;
import com.halaqa.halaqabackend.user.entity.User;

import java.util.Locale;

public final class PersonFactory {

    public static final String DELETED_NAME = "Deleted account";

    private PersonFactory() {
    }

    public static Person from(User user) {
        if (user.isDeleted()) {
            return new Person(user.getId(), DELETED_NAME, initialsOf(DELETED_NAME), null, true);
        }
        return new Person(user.getId(), user.getName(), initialsOf(user.getName()), user.getAvatarUrl(), false);
    }

    // Must match the frontend's initialsOf, or the two sides show different badges.
    public static String initialsOf(String name) {
        String[] parts = name == null ? new String[0] : name.trim().split("\\s+");
        if (parts.length == 0 || parts[0].isEmpty()) {
            return "?";
        }
        // Locale.ROOT: the default locale turns "i" into "İ" on a Turkish system.
        if (parts.length == 1) {
            return parts[0].substring(0, Math.min(2, parts[0].length())).toUpperCase(Locale.ROOT);
        }
        return (parts[0].substring(0, 1) + parts[parts.length - 1].substring(0, 1)).toUpperCase(Locale.ROOT);
    }
}
