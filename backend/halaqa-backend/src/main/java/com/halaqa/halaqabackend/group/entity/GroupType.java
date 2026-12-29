package com.halaqa.halaqabackend.group.entity;

import com.fasterxml.jackson.annotation.JsonCreator;
import com.fasterxml.jackson.annotation.JsonValue;
import com.halaqa.halaqabackend.common.model.LabeledEnum;
import com.halaqa.halaqabackend.common.model.LabeledEnumConverter;

/** The group types of §5.1 (LIST-12). */
public enum GroupType implements LabeledEnum {
    COMMUNITY("Community"),
    EXAM_PREP("Exam Prep"),
    PROJECT_TEAM("Project Team"),
    STUDY_GROUP("Study Group");

    private final String label;

    GroupType(String label) {
        this.label = label;
    }

    @JsonValue
    @Override
    public String label() {
        return label;
    }

    @JsonCreator
    public static GroupType of(String label) {
        return LabeledEnum.fromLabel(GroupType.class, label)
                .orElseThrow(() -> new IllegalArgumentException("Unknown group type: " + label));
    }

    public static class Converter extends LabeledEnumConverter<GroupType> {
        public Converter() {
            super(GroupType.class);
        }
    }
}
