package com.halaqa.halaqabackend.auth;

import com.halaqa.halaqabackend.auth.dto.ChangePasswordRequest;
import com.halaqa.halaqabackend.auth.dto.CodeRequest;
import com.halaqa.halaqabackend.auth.dto.EmailChangeResponse;
import com.halaqa.halaqabackend.auth.dto.EmailRequest;
import com.halaqa.halaqabackend.auth.dto.LinkedAccountResponse;
import com.halaqa.halaqabackend.auth.dto.SetPasswordRequest;
import com.halaqa.halaqabackend.auth.dto.TwoFactorSetupResponse;
import com.halaqa.halaqabackend.security.AuthUser;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.servlet.support.ServletUriComponentsBuilder;
import org.springframework.web.util.HtmlUtils;

import java.util.List;

@RestController
@RequestMapping("/api/me")
public class AccountController {

    private final PasswordService passwords;
    private final EmailChangeService emails;
    private final TwoFactorService twoFactor;
    private final LinkedAccountService accounts;

    public AccountController(PasswordService passwords, EmailChangeService emails, TwoFactorService twoFactor,
                             LinkedAccountService accounts) {
        this.passwords = passwords;
        this.emails = emails;
        this.twoFactor = twoFactor;
        this.accounts = accounts;
    }

    @PostMapping("/password")
    public ResponseEntity<Void> changePassword(@AuthenticationPrincipal AuthUser me, @RequestBody ChangePasswordRequest request) {
        passwords.change(me.id(), request);
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/password/set")
    public ResponseEntity<Void> setPassword(@AuthenticationPrincipal AuthUser me, @RequestBody SetPasswordRequest request) {
        passwords.set(me, request);
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/email")
    public ResponseEntity<EmailChangeResponse> requestEmailChange(@AuthenticationPrincipal AuthUser me, @RequestBody EmailRequest request) {
        String base = ServletUriComponentsBuilder.fromCurrentContextPath().build().toUriString();
        return ResponseEntity.status(HttpStatus.ACCEPTED)
                .body(new EmailChangeResponse(emails.request(me.id(), request.email(), base)));
    }

    // Opened from the email in a plain browser tab, so it answers with a page, not JSON.
    @GetMapping(value = "/email/confirm", produces = MediaType.TEXT_HTML_VALUE)
    public ResponseEntity<String> confirmEmail(@RequestParam(required = false) String token) {
        return emails.confirm(token)
                .map(email -> ResponseEntity.ok(page("Email confirmed",
                        "Your Halaqa email is now " + HtmlUtils.htmlEscape(email) + ". You can close this tab.")))
                .orElseGet(() -> ResponseEntity.badRequest().body(page("Link expired",
                        "This confirmation link is no longer valid. Request a new one from Settings.")));
    }

    @GetMapping("/accounts")
    public List<LinkedAccountResponse> accounts(@AuthenticationPrincipal AuthUser me) {
        return accounts.list(me.id());
    }

    @DeleteMapping("/accounts/{provider}")
    public List<LinkedAccountResponse> unlink(@AuthenticationPrincipal AuthUser me, @PathVariable String provider) {
        return accounts.unlink(me.id(), provider);
    }

    @PostMapping("/2fa/enable")
    public TwoFactorSetupResponse enableTwoFactor(@AuthenticationPrincipal AuthUser me) {
        return twoFactor.enable(me.id());
    }

    @PostMapping("/2fa/verify")
    public ResponseEntity<Void> verifyTwoFactor(@AuthenticationPrincipal AuthUser me, @RequestBody CodeRequest request) {
        twoFactor.verify(me.id(), request.code());
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/2fa/disable")
    public ResponseEntity<Void> disableTwoFactor(@AuthenticationPrincipal AuthUser me, @RequestBody CodeRequest request) {
        twoFactor.disable(me.id(), request.code());
        return ResponseEntity.noContent().build();
    }

    private static String page(String title, String message) {
        return "<!doctype html><html lang=\"en\"><head><meta charset=\"utf-8\"><title>" + title + " · Halaqa</title></head>"
                + "<body style=\"font-family:system-ui,sans-serif;max-width:32rem;margin:4rem auto;padding:0 1rem\">"
                + "<h1>" + title + "</h1><p>" + message + "</p></body></html>";
    }
}
