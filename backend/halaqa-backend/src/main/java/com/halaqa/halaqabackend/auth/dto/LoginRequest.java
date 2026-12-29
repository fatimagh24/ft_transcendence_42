package com.halaqa.halaqabackend.auth.dto;

// Boolean, not boolean: a body without rememberMe must mean false, not a 400.
public record LoginRequest(String email, String password, Boolean rememberMe) {

    public boolean remembered() {
        return Boolean.TRUE.equals(rememberMe);
    }
}
