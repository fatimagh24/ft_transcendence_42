package com.halaqa.halaqabackend.auth;

import com.halaqa.halaqabackend.auth.dto.ChangePasswordRequest;
import com.halaqa.halaqabackend.auth.dto.SetPasswordRequest;
import com.halaqa.halaqabackend.auth.entity.VerificationCodeType;
import com.halaqa.halaqabackend.common.exception.ApiException;
import com.halaqa.halaqabackend.common.exception.BadRequestException;
import com.halaqa.halaqabackend.common.exception.ForbiddenException;
import com.halaqa.halaqabackend.common.exception.NotFoundException;
import com.halaqa.halaqabackend.common.exception.TooManyRequestsException;
import com.halaqa.halaqabackend.mail.MailService;
import com.halaqa.halaqabackend.security.AuthUser;
import com.halaqa.halaqabackend.user.entity.User;
import com.halaqa.halaqabackend.user.repository.UserRepository;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Clock;
import java.time.Duration;

@Service
public class PasswordService {

    static final Duration REAUTH_WINDOW = Duration.ofMinutes(10);
    static final Duration RESET_TOKEN_TTL = Duration.ofMinutes(15);

    private final UserRepository users;
    private final PasswordEncoder encoder;
    private final RefreshTokenService refreshTokens;
    private final VerificationCodeService codes;
    private final MailService mail;
    private final Clock clock;

    public PasswordService(UserRepository users, PasswordEncoder encoder, RefreshTokenService refreshTokens,
                           VerificationCodeService codes, MailService mail, Clock clock) {
        this.users = users;
        this.encoder = encoder;
        this.refreshTokens = refreshTokens;
        this.codes = codes;
        this.mail = mail;
        this.clock = clock;
    }

    @Transactional
    public void change(String userId, ChangePasswordRequest request) {
        User user = active(userId);
        if (user.getPasswordHash() == null) {
            throw new BadRequestException("This account has no password yet. Set one instead.", "currentPassword");
        }
        if (request.currentPassword() == null || !encoder.matches(request.currentPassword(), user.getPasswordHash())) {
            throw new BadRequestException("Current password is incorrect.", "currentPassword");
        }
        PasswordPolicy.check(request.newPassword(), "newPassword");
        if (encoder.matches(request.newPassword(), user.getPasswordHash())) {
            throw new BadRequestException("New password must differ from current password.", "newPassword");
        }
        requireConfirmed(request.newPassword(), request.confirmPassword());
        replacePassword(user, request.newPassword());
    }

    // A Google-only account adds a password. The 10-minute auth_time rule stops someone at an
    // unlocked laptop from adding a password to an old session (decision 19: 403, never 401).
    @Transactional
    public void set(AuthUser caller, SetPasswordRequest request) {
        User user = active(caller.id());
        if (user.getPasswordHash() != null) {
            throw new BadRequestException("This account already has a password. Use change password instead.", "newPassword");
        }
        if (caller.authTime().isBefore(clock.instant().minus(REAUTH_WINDOW))) {
            throw new ForbiddenException("Sign in again to set a password.", "currentPassword");
        }
        PasswordPolicy.check(request.newPassword(), "newPassword");
        requireConfirmed(request.newPassword(), request.confirmPassword());
        user.setPasswordHash(encoder.encode(request.newPassword()));
    }

    // Always the same answer (§3.1), known address or not, rate-limited or not.
    @Transactional
    public void forgot(String rawEmail) {
        String email;
        try {
            email = Inputs.email(rawEmail);
        } catch (BadRequestException e) {
            return;
        }
        users.findByEmail(email).filter(user -> !user.isDeleted()).ifPresent(user -> {
            try {
                String code = codes.issue(email, VerificationCodeType.RESET_PASSWORD, user);
                mail.sendCode(email, "reset your password", code);
            } catch (TooManyRequestsException ignored) {
                // silent on purpose: a 429 here would tell an attacker the address exists
            }
        });
    }

    @Transactional(noRollbackFor = ApiException.class)
    public String verifyResetCode(String rawEmail, String code) {
        String email = Inputs.email(rawEmail);
        codes.consume(email, VerificationCodeType.RESET_PASSWORD, code);
        User user = users.findByEmail(email).filter(u -> !u.isDeleted())
                .orElseThrow(() -> new BadRequestException("That code has expired. Request a new one.", "code")
                        .withCode("EXPIRED_CODE"));
        return codes.issueToken(email, VerificationCodeType.RESET_TOKEN, user, RESET_TOKEN_TTL);
    }

    @Transactional
    public void reset(String resetToken, String newPassword) {
        User user = codes.consumeToken(resetToken, VerificationCodeType.RESET_TOKEN)
                .map(token -> token.getUser())
                .filter(u -> u != null && !u.isDeleted())
                .orElseThrow(() -> new BadRequestException("This reset link has expired. Start again.")
                        .withCode("INVALID_RESET_TOKEN"));
        PasswordPolicy.check(newPassword, "newPassword");
        replacePassword(user, newPassword);
    }

    // Bumping tokenVersion ends every session, this one included (§4.2, SET-09).
    private void replacePassword(User user, String newPassword) {
        user.setPasswordHash(encoder.encode(newPassword));
        refreshTokens.endEverySession(user);
    }

    private static void requireConfirmed(String newPassword, String confirmPassword) {
        if (!newPassword.equals(confirmPassword)) {
            throw new BadRequestException("Passwords do not match.", "confirmPassword");
        }
    }

    private User active(String userId) {
        return users.findById(userId).filter(u -> !u.isDeleted())
                .orElseThrow(() -> new NotFoundException("User not found."));
    }
}
