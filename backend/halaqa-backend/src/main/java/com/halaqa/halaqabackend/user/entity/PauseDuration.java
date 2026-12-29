package com.halaqa.halaqabackend.user.entity;

import com.fasterxml.jackson.annotation.JsonCreator;
import com.fasterxml.jackson.annotation.JsonValue;
import com.halaqa.halaqabackend.common.model.LabeledEnum;
import com.halaqa.halaqabackend.common.model.LabeledEnumConverter;

/** Length of a notification pause (§4.3). */
public enum PauseDuration implements LabeledEnum {
    MINUTES_30("30m"),
    HOUR_1("1h"),
    HOURS_4("4h"),
    TOMORROW("tomorrow"),
    CUSTOM("custom");

    private final String label;

    PauseDuration(String label) {
        this.label = label;
    }

    @JsonValue
    @Override
    public String label() {
        return label;
    }

    @JsonCreator
    public static PauseDuration of(String label) {
        return LabeledEnum.fromLabel(PauseDuration.class, label)
                .orElseThrow(() -> new IllegalArgumentException("Unknown pause duration: " + label));
    }

    public static class Converter extends LabeledEnumConverter<PauseDuration> {
        public Converter() {
            super(PauseDuration.class);
        }
    }
}
