package com.halaqa.halaqabackend.auth;

import com.halaqa.halaqabackend.auth.entity.VerificationCode;
import com.halaqa.halaqabackend.auth.entity.VerificationCodeType;
import com.halaqa.halaqabackend.common.exception.BadRequestException;
import com.halaqa.halaqabackend.common.exception.ConflictException;
import com.halaqa.halaqabackend.common.exception.NotFoundException;
import com.halaqa.halaqabackend.mail.MailService;
import com.halaqa.halaqabackend.user.entity.User;
import com.halaqa.halaqabackend.user.repository.UserRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Duration;
import java.util.Optional;

@Service
public class EmailChangeService {

    static final Duration LINK_TTL = Duration.ofHours(24);

    private final UserRepository users;
    private final VerificationCodeService codes;
    private final MailService mail;

    public EmailChangeService(UserRepository users, VerificationCodeService codes, MailService mail) {
        this.users = users;
        this.codes = codes;
        this.mail = mail;
    }

    /** @param confirmBaseUrl this server's own address, as the request reached it */
    @Transactional
    public String request(String userId, String rawEmail, String confirmBaseUrl) {
        User user = users.findById(userId).filter(u -> !u.isDeleted())
                .orElseThrow(() -> new NotFoundException("User not found."));
        String email = Inputs.email(rawEmail);
        if (email.equalsIgnoreCase(user.getEmail())) {
            throw new BadRequestException("That is already your email address.", "email");
        }
        if (users.existsByEmail(email)) {
            throw new ConflictException("An account with this email already exists.", "email").withCode("EMAIL_TAKEN");
        }
        String token = codes.issueToken(email, VerificationCodeType.CHANGE_EMAIL, user, LINK_TTL);
        user.setPendingEmail(email);
        // The link goes to the new address: clicking it proves the person owns it.
        mail.send(email, "Confirm your new Halaqa email",
                "Open this link to make " + email + " your Halaqa email:\n\n"
                        + confirmBaseUrl + "/api/me/email/confirm?token=" + token
                        + "\n\nThe link works for 24 hours. If you did not ask for this, ignore this email.");
        return email;
    }

    /** @return the new address, or empty when the link is unknown, used, expired or superseded */
    @Transactional
    public Optional<String> confirm(String token) {
        Optional<VerificationCode> code = codes.consumeToken(token, VerificationCodeType.CHANGE_EMAIL);
        if (code.isEmpty() || code.get().getUser() == null) {
            return Optional.empty();
        }
        User user = code.get().getUser();
        String email = code.get().getEmail();
        if (user.isDeleted() || !email.equals(user.getPendingEmail()) || users.existsByEmail(email)) {
            return Optional.empty();
        }
        user.setEmail(email);
        user.setPendingEmail(null);
        return Optional.of(email);
    }
}
