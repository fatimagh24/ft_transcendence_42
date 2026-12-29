package com.halaqa.halaqabackend.common.model;

import com.halaqa.halaqabackend.group.entity.GroupCategory;
import com.halaqa.halaqabackend.group.entity.GroupType;
import com.halaqa.halaqabackend.message.entity.MessageType;
import com.halaqa.halaqabackend.user.entity.PauseDuration;
import com.halaqa.halaqabackend.user.entity.TimeFormat;
import org.junit.jupiter.api.Test;
import tools.jackson.databind.json.JsonMapper;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class LabeledEnumTest {

    private final JsonMapper json = JsonMapper.builder().build();

    @Test
    void serializesAsContractLabel() {
        assertThat(json.writeValueAsString(GroupType.STUDY_GROUP)).isEqualTo("\"Study Group\"");
        assertThat(json.writeValueAsString(TimeFormat.H12)).isEqualTo("\"12h\"");
        assertThat(json.writeValueAsString(MessageType.TEXT)).isEqualTo("\"text\"");
        assertThat(json.writeValueAsString(PauseDuration.MINUTES_30)).isEqualTo("\"30m\"");
    }

    @Test
    void readsContractLabel() {
        assertThat(json.readValue("\"Computer Science\"", GroupCategory.class)).isEqualTo(GroupCategory.COMPUTER_SCIENCE);
    }

    @Test
    void rejectsJavaNameAndUnknownLabel() {
        assertThatThrownBy(() -> GroupType.of("STUDY_GROUP")).isInstanceOf(IllegalArgumentException.class);
        assertThatThrownBy(() -> GroupType.of("All Types")).isInstanceOf(IllegalArgumentException.class);
    }

    @Test
    void converterStoresLabel() {
        GroupType.Converter converter = new GroupType.Converter();

        assertThat(converter.convertToDatabaseColumn(GroupType.EXAM_PREP)).isEqualTo("Exam Prep");
        assertThat(converter.convertToEntityAttribute("Exam Prep")).isEqualTo(GroupType.EXAM_PREP);
        assertThat(converter.convertToDatabaseColumn(null)).isNull();
        assertThat(converter.convertToEntityAttribute(null)).isNull();
    }

    @Test
    void converterFailsLoudlyOnUnknownStoredValue() {
        assertThatThrownBy(() -> new GroupType.Converter().convertToEntityAttribute("Book Club"))
                .isInstanceOf(IllegalStateException.class);
    }
}
