package com.halaqa.halaqabackend.user.entity;

import com.fasterxml.jackson.annotation.JsonCreator;
import com.fasterxml.jackson.annotation.JsonValue;
import com.halaqa.halaqabackend.common.model.LabeledEnum;
import com.halaqa.halaqabackend.common.model.LabeledEnumConverter;

/** Which chat messages notify (§4.3, §10.3). */
public enum MessagesMode implements LabeledEnum {
    ALL("all"),
    MENTIONS("mentions"),
    OFF("off");

    private final String label;

    MessagesMode(String label) {
        this.label = label;
    }

    @JsonValue
    @Override
    public String label() {
        return label;
    }

    @JsonCreator
    public static MessagesMode of(String label) {
        return LabeledEnum.fromLabel(MessagesMode.class, label)
                .orElseThrow(() -> new IllegalArgumentException("Unknown messages mode: " + label));
    }

    public static class Converter extends LabeledEnumConverter<MessagesMode> {
        public Converter() {
            super(MessagesMode.class);
        }
    }
}
