package com.halaqa.halaqabackend.group.entity;

import com.fasterxml.jackson.annotation.JsonCreator;
import com.fasterxml.jackson.annotation.JsonValue;
import com.halaqa.halaqabackend.common.model.LabeledEnum;
import com.halaqa.halaqabackend.common.model.LabeledEnumConverter;

/** Card tint name; the client maps it through CATEGORY_ACCENTS (§5.1). */
public enum Accent implements LabeledEnum {
    VIOLET("violet"),
    SKY("sky"),
    AMBER("amber"),
    ROSE("rose");

    private final String label;

    Accent(String label) {
        this.label = label;
    }

    @JsonValue
    @Override
    public String label() {
        return label;
    }

    @JsonCreator
    public static Accent of(String label) {
        return LabeledEnum.fromLabel(Accent.class, label)
                .orElseThrow(() -> new IllegalArgumentException("Unknown accent: " + label));
    }

    public static class Converter extends LabeledEnumConverter<Accent> {
        public Converter() {
            super(Accent.class);
        }
    }
}
