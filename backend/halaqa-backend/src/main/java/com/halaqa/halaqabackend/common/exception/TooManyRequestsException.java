package com.halaqa.halaqabackend.common.exception;

import org.springframework.http.HttpStatus;

public class TooManyRequestsException extends ApiException {

    public TooManyRequestsException(String message) {
        super(HttpStatus.TOO_MANY_REQUESTS, message, null);
    }

    public TooManyRequestsException(String message, String field) {
        super(HttpStatus.TOO_MANY_REQUESTS, message, field);
    }
}
