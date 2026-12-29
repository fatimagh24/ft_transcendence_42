package com.halaqa.halaqabackend.common.exception;

import org.springframework.http.HttpStatus;

public class GoneException extends ApiException {

    public GoneException(String message) {
        super(HttpStatus.GONE, message, null);
    }

    public GoneException(String message, String field) {
        super(HttpStatus.GONE, message, field);
    }
}
