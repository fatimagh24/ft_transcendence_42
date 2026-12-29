package com.halaqa.halaqabackend.message.entity;

import com.fasterxml.jackson.annotation.JsonCreator;
import com.fasterxml.jackson.annotation.JsonValue;
import com.halaqa.halaqabackend.common.model.LabeledEnum;
import com.halaqa.halaqabackend.common.model.LabeledEnumConverter;

/** Message types (§8.1). SYSTEM is written by the server only. */
public enum MessageType implements LabeledEnum {
    TEXT("text"),
    FILE("file"),
    IMAGE("image"),
    SYSTEM("system");

    private final String label;

    MessageType(String label) {
        this.label = label;
    }

    @JsonValue
    @Override
    public String label() {
        return label;
    }

    @JsonCreator
    public static MessageType of(String label) {
        return LabeledEnum.fromLabel(MessageType.class, label)
                .orElseThrow(() -> new IllegalArgumentException("Unknown message type: " + label));
    }

    public static class Converter extends LabeledEnumConverter<MessageType> {
        public Converter() {
            super(MessageType.class);
        }
    }
}
