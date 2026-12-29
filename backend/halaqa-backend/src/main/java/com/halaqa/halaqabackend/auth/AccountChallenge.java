package com.halaqa.halaqabackend.auth;

import com.halaqa.halaqabackend.auth.dto.ChallengeRequest;
import com.halaqa.halaqabackend.auth.entity.VerificationCodeType;
import com.halaqa.halaqabackend.auth.repository.TwoFactorRepository;
import com.halaqa.halaqabackend.common.exception.ApiException;
import com.halaqa.halaqabackend.common.exception.BadRequestException;
import com.halaqa.halaqabackend.common.exception.NotFoundException;
import com.halaqa.halaqabackend.mail.MailService;
import com.halaqa.halaqabackend.user.entity.User;
import com.halaqa.halaqabackend.user.repository.UserRepository;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

// The proof asked before export and deletion (§10.2). It runs in its own transaction, before the
// work it guards, so a wrong email code still counts as an attempt when the request fails.
@Service
public class AccountChallenge {

    private final UserRepository users;
    private final TwoFactorRepository twoFactor;
    private final TwoFactorService twoFactorService;
    private final VerificationCodeService codes;
    private final PasswordEncoder encoder;
    private final MailService mail;

    public AccountChallenge(UserRepository users, TwoFactorRepository twoFactor, TwoFactorService twoFactorService,
                            VerificationCodeService codes, PasswordEncoder encoder, MailService mail) {
        this.users = users;
        this.twoFactor = twoFactor;
        this.twoFactorService = twoFactorService;
        this.codes = codes;
        this.encoder = encoder;
        this.mail = mail;
    }

    @Transactional
    public String sendDeletionCode(String userId) {
        User user = user(userId);
        String code = codes.issue(user.getEmail(), VerificationCodeType.DELETE_ACCOUNT, user);
        mail.sendCode(user.getEmail(), "confirm it is you", code);
        return user.getEmail();
    }

    @Transactional(noRollbackFor = ApiException.class)
    public void check(String userId, ChallengeRequest challenge) {
        User user = user(userId);
        if (challenge == null) {
            throw confirmFirst();
        }
        if (challenge.password() != null) {
            if (user.getPasswordHash() == null) {
                throw new BadRequestException("This account has no password. Confirm another way.", "password");
            }
            if (!encoder.matches(challenge.password(), user.getPasswordHash())) {
                throw new BadRequestException("Incorrect password.", "password");
            }
        } else if (challenge.totpCode() != null) {
            if (!twoFactor.isEnabled(userId)) {
                throw new BadRequestException("Two-factor authentication is not enabled.", "totpCode");
            }
            if (!twoFactorService.acceptsTotp(userId, challenge.totpCode())) {
                throw new BadRequestException("That code isn't right. Try again.", "totpCode");
            }
        } else if (challenge.emailCode() != null) {
            try {
                codes.consume(user.getEmail(), VerificationCodeType.DELETE_ACCOUNT, challenge.emailCode());
            } catch (ApiException e) {
                throw new BadRequestException(e.getMessage(), "emailCode").withCode(e.getCode());
            }
        } else {
            throw confirmFirst();
        }
    }

    private User user(String userId) {
        return users.findById(userId).filter(u -> !u.isDeleted())
                .orElseThrow(() -> new NotFoundException("User not found."));
    }

    private static BadRequestException confirmFirst() {
        return new BadRequestException("Confirm it is you first.", "password");
    }
}
