package com.halaqa.halaqabackend.user;

import com.halaqa.halaqabackend.common.dto.Person;
import com.halaqa.halaqabackend.user.entity.User;
import org.junit.jupiter.api.Test;

import java.time.Instant;

import static org.assertj.core.api.Assertions.assertThat;

class PersonFactoryTest {

    @Test
    void activeUserKeepsNameAndAvatar() {
        User user = user("Omar Farooq");
        user.setAvatarUrl("/api/files/a-1");

        assertThat(PersonFactory.from(user))
                .isEqualTo(new Person("u-1", "Omar Farooq", "OF", "/api/files/a-1", false));
    }

    @Test
    void deletedUserIsRenamedAndLosesAvatar() {
        User user = user("Omar Farooq");
        user.setAvatarUrl("/api/files/a-1");
        user.setDeletedAt(Instant.parse("2026-09-01T00:00:00Z"));

        assertThat(PersonFactory.from(user))
                .isEqualTo(new Person("u-1", "Deleted account", "DA", null, true));
    }

    @Test
    void initialsUseFirstAndLastWord() {
        assertThat(PersonFactory.initialsOf("Sara Al Haddad")).isEqualTo("SH");
        assertThat(PersonFactory.initialsOf("  alex   chen ")).isEqualTo("AC");
    }

    @Test
    void initialsOfOneWordAreItsFirstTwoLetters() {
        assertThat(PersonFactory.initialsOf("omar")).isEqualTo("OM");
        assertThat(PersonFactory.initialsOf("Q")).isEqualTo("Q");
    }

    @Test
    void initialsOfBlankNameAreQuestionMark() {
        assertThat(PersonFactory.initialsOf("   ")).isEqualTo("?");
        assertThat(PersonFactory.initialsOf(null)).isEqualTo("?");
    }

    @Test
    void initialsIgnoreDefaultLocale() {
        assertThat(PersonFactory.initialsOf("ilker inan")).isEqualTo("II");
    }

    private static User user(String name) {
        User user = new User();
        user.setId("u-1");
        user.setName(name);
        return user;
    }
}
