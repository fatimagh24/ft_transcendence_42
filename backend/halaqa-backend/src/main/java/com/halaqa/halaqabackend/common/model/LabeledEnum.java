package com.halaqa.halaqabackend.common.model;

import java.util.Arrays;
import java.util.Optional;

/**
 * An enum whose contract value is not its Java name: "Study Group", "12h", "text".
 * The label is what goes over the wire and into the database.
 */
public interface LabeledEnum {

    String label();

    static <E extends Enum<E> & LabeledEnum> Optional<E> fromLabel(Class<E> type, String label) {
        return Arrays.stream(type.getEnumConstants())
                .filter(e -> e.label().equals(label))
                .findFirst();
    }
}
