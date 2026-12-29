package com.halaqa.halaqabackend.common.exception;

import org.springframework.http.HttpStatus;

public class NotFoundException extends ApiException {

    public NotFoundException(String message) {
        super(HttpStatus.NOT_FOUND, message, null);
    }

    public NotFoundException(String message, String field) {
        super(HttpStatus.NOT_FOUND, message, field);
    }
}
