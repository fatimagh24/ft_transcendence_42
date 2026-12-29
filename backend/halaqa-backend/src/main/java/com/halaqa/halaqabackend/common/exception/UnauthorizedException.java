package com.halaqa.halaqabackend.common.exception;

import org.springframework.http.HttpStatus;

public class UnauthorizedException extends ApiException {

    public UnauthorizedException(String message) {
        super(HttpStatus.UNAUTHORIZED, message, null);
    }

    public UnauthorizedException(String message, String field) {
        super(HttpStatus.UNAUTHORIZED, message, field);
    }
}
