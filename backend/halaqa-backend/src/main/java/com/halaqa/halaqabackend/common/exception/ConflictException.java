package com.halaqa.halaqabackend.common.exception;

import org.springframework.http.HttpStatus;

public class ConflictException extends ApiException {

    public ConflictException(String message) {
        super(HttpStatus.CONFLICT, message, null);
    }

    public ConflictException(String message, String field) {
        super(HttpStatus.CONFLICT, message, field);
    }
}
