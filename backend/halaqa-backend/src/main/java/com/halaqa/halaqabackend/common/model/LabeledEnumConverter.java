package com.halaqa.halaqabackend.common.model;

import jakarta.persistence.AttributeConverter;

public abstract class LabeledEnumConverter<E extends Enum<E> & LabeledEnum> implements AttributeConverter<E, String> {

    private final Class<E> type;

    protected LabeledEnumConverter(Class<E> type) {
        this.type = type;
    }

    @Override
    public String convertToDatabaseColumn(E value) {
        return value == null ? null : value.label();
    }

    @Override
    public E convertToEntityAttribute(String label) {
        if (label == null) {
            return null;
        }
        return LabeledEnum.fromLabel(type, label)
                .orElseThrow(() -> new IllegalStateException("Unknown " + type.getSimpleName() + " in database: " + label));
    }
}
