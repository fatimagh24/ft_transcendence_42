package com.halaqa.halaqabackend.auth;

import com.halaqa.halaqabackend.auth.dto.AuthResponse;
import com.halaqa.halaqabackend.auth.dto.EmailRequest;
import com.halaqa.halaqabackend.auth.dto.LoginRequest;
import com.halaqa.halaqabackend.auth.dto.RegisterRequest;
import com.halaqa.halaqabackend.auth.dto.ResetPasswordRequest;
import com.halaqa.halaqabackend.auth.dto.ResetTokenResponse;
import com.halaqa.halaqabackend.auth.dto.TwoFactorChallengeResponse;
import com.halaqa.halaqabackend.auth.dto.TwoFactorLoginRequest;
import com.halaqa.halaqabackend.auth.dto.VerifyRequest;
import org.springframework.http.HttpHeaders;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.CookieValue;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.Map;

@RestController
@RequestMapping("/api/auth")
public class AuthController {

    private final AuthService auth;
    private final TwoFactorService twoFactor;
    private final PasswordService passwords;
    private final RefreshCookie cookie;

    public AuthController(AuthService auth, TwoFactorService twoFactor, PasswordService passwords, RefreshCookie cookie) {
        this.auth = auth;
        this.twoFactor = twoFactor;
        this.passwords = passwords;
        this.cookie = cookie;
    }

    @PostMapping("/register")
    public ResponseEntity<Void> register(@RequestBody RegisterRequest request) {
        auth.register(request);
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/verify/send")
    public ResponseEntity<Void> sendCode(@RequestBody EmailRequest request) {
        auth.resendCode(request.email());
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/verify")
    public ResponseEntity<AuthResponse> verify(@RequestBody VerifyRequest request) {
        return withCookie(auth.verify(request.email(), request.code()));
    }

    @PostMapping("/login")
    public ResponseEntity<?> login(@RequestBody LoginRequest request) {
        return switch (auth.login(request)) {
            case AuthService.Session session -> withCookie(session);
            case AuthService.Challenge challenge -> ResponseEntity.ok(new TwoFactorChallengeResponse(challenge.challengeId()));
        };
    }

    @PostMapping("/login/2fa")
    public ResponseEntity<AuthResponse> loginTwoFactor(@RequestBody TwoFactorLoginRequest request) {
        return withCookie(twoFactor.login(request.challengeId(), request.code()));
    }

    // Always 200 (§3.1), whether or not the address has an account.
    @PostMapping("/password/forgot")
    public Map<String, Object> forgotPassword(@RequestBody EmailRequest request) {
        passwords.forgot(request.email());
        return Map.of();
    }

    @PostMapping("/password/verify")
    public ResetTokenResponse verifyResetCode(@RequestBody VerifyRequest request) {
        return new ResetTokenResponse(passwords.verifyResetCode(request.email(), request.code()));
    }

    @PostMapping("/password/reset")
    public ResponseEntity<Void> resetPassword(@RequestBody ResetPasswordRequest request) {
        passwords.reset(request.resetToken(), request.newPassword());
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/refresh")
    public ResponseEntity<AuthResponse> refresh(@CookieValue(name = RefreshCookie.NAME, required = false) String token) {
        return token == null ? ResponseEntity.noContent().build() : withCookie(auth.refresh(token));
    }

    @PostMapping("/logout")
    public ResponseEntity<Void> logout(@CookieValue(name = RefreshCookie.NAME, required = false) String token) {
        auth.logout(token);
        return ResponseEntity.noContent().header(HttpHeaders.SET_COOKIE, cookie.clear().toString()).build();
    }

    private ResponseEntity<AuthResponse> withCookie(AuthService.Session session) {
        return ResponseEntity.ok()
                .header(HttpHeaders.SET_COOKIE, cookie.issue(session.refreshToken(), session.rememberMe()).toString())
                .body(session.body());
    }
}
