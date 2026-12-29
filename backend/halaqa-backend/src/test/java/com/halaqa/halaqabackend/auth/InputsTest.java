package com.halaqa.halaqabackend.auth;

import com.halaqa.halaqabackend.common.exception.BadRequestException;
import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class InputsTest {

    @Test
    void emailIsTrimmedAndLowerCased() {
        assertThat(Inputs.email("  Alex@Example.EDU ")).isEqualTo("alex@example.edu");
    }

    @Test
    void badEmailNamesTheEmailField() {
        assertThatThrownBy(() -> Inputs.email("alex@example"))
                .isInstanceOf(BadRequestException.class)
                .hasFieldOrPropertyWithValue("field", "email");
        assertThatThrownBy(() -> Inputs.email(null)).isInstanceOf(BadRequestException.class);
    }

    @Test
    void nameIsTwoToFiftyAfterTrim() {
        assertThat(Inputs.name("  Al ")).isEqualTo("Al");
        assertThatThrownBy(() -> Inputs.name(" A ")).hasFieldOrPropertyWithValue("field", "name");
        assertThatThrownBy(() -> Inputs.name("x".repeat(51))).hasFieldOrPropertyWithValue("field", "name");
    }
}
