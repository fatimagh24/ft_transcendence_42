package com.halaqa.halaqabackend.common.json;

import com.halaqa.halaqabackend.common.exception.BadRequestException;
import tools.jackson.databind.JsonNode;

import java.util.ArrayList;
import java.util.List;

// Partial-merge bodies (PATCH /me, PATCH /me/settings) are read as a tree, so a key that is
// absent can be told apart from a key sent as null. Every type error names its key.
public final class JsonFields {

    private JsonFields() {
    }

    public static JsonNode object(JsonNode body) {
        if (body == null || !body.isObject()) {
            throw new BadRequestException("The request body must be a JSON object.");
        }
        return body;
    }

    public static String text(JsonNode value, String field) {
        if (value.isNull()) {
            return null;
        }
        if (!value.isString()) {
            throw new BadRequestException("Must be text.", field);
        }
        return value.stringValue();
    }

    public static boolean bool(JsonNode value, String field) {
        if (!value.isBoolean()) {
            throw new BadRequestException("Must be true or false.", field);
        }
        return value.booleanValue();
    }

    public static List<String> strings(JsonNode value, String field) {
        if (!value.isArray()) {
            throw new BadRequestException("Must be a list.", field);
        }
        List<String> items = new ArrayList<>();
        for (JsonNode item : value.values()) {
            if (!item.isString()) {
                throw new BadRequestException("Every item must be text.", field);
            }
            items.add(item.stringValue());
        }
        return items;
    }
}
