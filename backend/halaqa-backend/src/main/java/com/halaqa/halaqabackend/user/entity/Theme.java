package com.halaqa.halaqabackend.user.entity;

import com.fasterxml.jackson.annotation.JsonCreator;
import com.fasterxml.jackson.annotation.JsonValue;
import com.halaqa.halaqabackend.common.model.LabeledEnum;
import com.halaqa.halaqabackend.common.model.LabeledEnumConverter;

/** Theme preference (§4.3). */
public enum Theme implements LabeledEnum {
    LIGHT("light"),
    DARK("dark"),
    SYSTEM("system");

    private final String label;

    Theme(String label) {
        this.label = label;
    }

    @JsonValue
    @Override
    public String label() {
        return label;
    }

    @JsonCreator
    public static Theme of(String label) {
        return LabeledEnum.fromLabel(Theme.class, label)
                .orElseThrow(() -> new IllegalArgumentException("Unknown theme: " + label));
    }

    public static class Converter extends LabeledEnumConverter<Theme> {
        public Converter() {
            super(Theme.class);
        }
    }
}
