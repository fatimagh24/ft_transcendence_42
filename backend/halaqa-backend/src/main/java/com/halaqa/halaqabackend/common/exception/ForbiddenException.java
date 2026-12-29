package com.halaqa.halaqabackend.common.exception;

import org.springframework.http.HttpStatus;

public class ForbiddenException extends ApiException {

    public ForbiddenException(String message) {
        super(HttpStatus.FORBIDDEN, message, null);
    }

    public ForbiddenException(String message, String field) {
        super(HttpStatus.FORBIDDEN, message, field);
    }
}
