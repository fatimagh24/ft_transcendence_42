package com.halaqa.halaqabackend.auth;

import com.halaqa.halaqabackend.common.exception.BadRequestException;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;

import static org.assertj.core.api.Assertions.assertThatCode;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class PasswordPolicyTest {

    @ParameterizedTest
    @ValueSource(strings = {"Abcdef1!", "Zz9~zzzz", "Pass word1?"})
    void acceptsEveryRuleMet(String password) {
        assertThatCode(() -> PasswordPolicy.check(password, "password")).doesNotThrowAnyException();
    }

    @ParameterizedTest
    @ValueSource(strings = {"Ab1!", "abcdef1!", "ABCDEF1!", "Abcdefg!", "Abcdefg1", "Abcdefg1£"})
    void rejectsAnyMissingRule(String password) {
        assertThatThrownBy(() -> PasswordPolicy.check(password, "newPassword"))
                .isInstanceOf(BadRequestException.class)
                .hasFieldOrPropertyWithValue("field", "newPassword");
    }

    @Test
    void rejectsNullAndTooLong() {
        String prefix = UUID.randomUUID() + "Aa1!";
        assertThatCode(() -> PasswordPolicy.check(prefix + "x".repeat(72 - prefix.length()), "password")).doesNotThrowAnyException();
        assertThatThrownBy(() -> PasswordPolicy.check(prefix + "\u00e9".repeat((72 - prefix.length()) / 2 + 1), "password"))
                .isInstanceOf(BadRequestException.class);
        assertThatThrownBy(() -> PasswordPolicy.check(null, "password")).isInstanceOf(BadRequestException.class);
        assertThatThrownBy(() -> PasswordPolicy.check(prefix + "x".repeat(73 - prefix.length()), "password"))
                .hasMessageContaining("at most 72");
    }
}
