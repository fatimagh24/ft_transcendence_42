package com.halaqa.halaqabackend.common.dto;

import com.fasterxml.jackson.annotation.JsonInclude;

// code is optional (EMAIL_TAKEN, INVALID_CODE, …); the frontend copies it onto the thrown Error (§1.0).
public record ErrorResponse(String message, String field, @JsonInclude(JsonInclude.Include.NON_NULL) String code) {

    public ErrorResponse(String message, String field) {
        this(message, field, null);
    }
}
