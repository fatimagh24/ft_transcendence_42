package com.halaqa.halaqabackend.group.entity;

import com.fasterxml.jackson.annotation.JsonCreator;
import com.fasterxml.jackson.annotation.JsonValue;
import com.halaqa.halaqabackend.common.model.LabeledEnum;
import com.halaqa.halaqabackend.common.model.LabeledEnumConverter;

/** How a group admits people (§5.1). */
public enum MembershipType implements LabeledEnum {
    OPEN_TO_JOIN("Open to Join"),
    REQUEST_TO_JOIN("Request to Join");

    private final String label;

    MembershipType(String label) {
        this.label = label;
    }

    @JsonValue
    @Override
    public String label() {
        return label;
    }

    @JsonCreator
    public static MembershipType of(String label) {
        return LabeledEnum.fromLabel(MembershipType.class, label)
                .orElseThrow(() -> new IllegalArgumentException("Unknown membership type: " + label));
    }

    public static class Converter extends LabeledEnumConverter<MembershipType> {
        public Converter() {
            super(MembershipType.class);
        }
    }
}
