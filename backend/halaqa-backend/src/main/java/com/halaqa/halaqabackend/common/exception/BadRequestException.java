package com.halaqa.halaqabackend.common.exception;

import org.springframework.http.HttpStatus;

public class BadRequestException extends ApiException {

    public BadRequestException(String message) {
        super(HttpStatus.BAD_REQUEST, message, null);
    }

    public BadRequestException(String message, String field) {
        super(HttpStatus.BAD_REQUEST, message, field);
    }
}
