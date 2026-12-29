package com.halaqa.halaqabackend.auth;

import org.springframework.http.ResponseCookie;
import org.springframework.stereotype.Component;

@Component
public class RefreshCookie {

    public static final String NAME = "halaqa_refresh";
    // Only the auth endpoints ever need it, so no other request carries it.
    static final String PATH = "/api/auth";

    public ResponseCookie issue(String token, boolean rememberMe) {
        ResponseCookie.ResponseCookieBuilder cookie = base(token);
        if (rememberMe) {
            cookie.maxAge(RefreshTokenService.REMEMBER_ME_TTL);
        }
        // Without Max-Age it is a session cookie: gone when the browser closes (§3.2).
        return cookie.build();
    }

    public ResponseCookie clear() {
        return base("").maxAge(0).build();
    }

    private static ResponseCookie.ResponseCookieBuilder base(String value) {
        return ResponseCookie.from(NAME, value)
                .httpOnly(true)
                .secure(true)
                .sameSite("Lax")
                .path(PATH);
    }
}
