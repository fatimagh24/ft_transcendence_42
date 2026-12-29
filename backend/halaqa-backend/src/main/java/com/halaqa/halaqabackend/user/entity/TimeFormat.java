package com.halaqa.halaqabackend.user.entity;

import com.fasterxml.jackson.annotation.JsonCreator;
import com.fasterxml.jackson.annotation.JsonValue;
import com.halaqa.halaqabackend.common.model.LabeledEnum;
import com.halaqa.halaqabackend.common.model.LabeledEnumConverter;

/** Clock preference (§4.3); display only. */
public enum TimeFormat implements LabeledEnum {
    H12("12h"),
    H24("24h");

    private final String label;

    TimeFormat(String label) {
        this.label = label;
    }

    @JsonValue
    @Override
    public String label() {
        return label;
    }

    @JsonCreator
    public static TimeFormat of(String label) {
        return LabeledEnum.fromLabel(TimeFormat.class, label)
                .orElseThrow(() -> new IllegalArgumentException("Unknown time format: " + label));
    }

    public static class Converter extends LabeledEnumConverter<TimeFormat> {
        public Converter() {
            super(TimeFormat.class);
        }
    }
}
