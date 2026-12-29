package com.halaqa.halaqabackend.group.entity;

import com.fasterxml.jackson.annotation.JsonCreator;
import com.fasterxml.jackson.annotation.JsonValue;
import com.halaqa.halaqabackend.common.model.LabeledEnum;
import com.halaqa.halaqabackend.common.model.LabeledEnumConverter;

/** The closed category list of §5.1 (LIST-12). */
public enum GroupCategory implements LabeledEnum {
    BUSINESS("Business"),
    COMPUTER_SCIENCE("Computer Science"),
    DATA_SCIENCE("Data Science"),
    DESIGN("Design"),
    INFORMATION_SYSTEMS("Information Systems"),
    MATHEMATICS("Mathematics"),
    SOFTWARE_ENGINEERING("Software Engineering"),
    OTHER("Other");

    private final String label;

    GroupCategory(String label) {
        this.label = label;
    }

    @JsonValue
    @Override
    public String label() {
        return label;
    }

    @JsonCreator
    public static GroupCategory of(String label) {
        return LabeledEnum.fromLabel(GroupCategory.class, label)
                .orElseThrow(() -> new IllegalArgumentException("Unknown category: " + label));
    }

    public static class Converter extends LabeledEnumConverter<GroupCategory> {
        public Converter() {
            super(GroupCategory.class);
        }
    }
}
