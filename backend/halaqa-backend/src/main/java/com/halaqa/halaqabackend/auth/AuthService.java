package com.halaqa.halaqabackend.auth;

import com.halaqa.halaqabackend.auth.dto.AuthResponse;
import com.halaqa.halaqabackend.auth.dto.LoginRequest;
import com.halaqa.halaqabackend.auth.dto.RegisterRequest;
import com.halaqa.halaqabackend.auth.entity.LoginChallenge;
import com.halaqa.halaqabackend.auth.entity.PendingRegistration;
import com.halaqa.halaqabackend.auth.entity.VerificationCodeType;
import com.halaqa.halaqabackend.auth.repository.LoginChallengeRepository;
import com.halaqa.halaqabackend.auth.repository.PendingRegistrationRepository;
import com.halaqa.halaqabackend.auth.repository.TwoFactorRepository;
import com.halaqa.halaqabackend.common.exception.ApiException;
import com.halaqa.halaqabackend.common.exception.BadRequestException;
import com.halaqa.halaqabackend.common.exception.ConflictException;
import com.halaqa.halaqabackend.mail.MailService;
import com.halaqa.halaqabackend.security.JwtService;
import com.halaqa.halaqabackend.user.UserViews;
import com.halaqa.halaqabackend.user.entity.User;
import com.halaqa.halaqabackend.user.entity.UserSetting;
import com.halaqa.halaqabackend.user.repository.UserRepository;
import com.halaqa.halaqabackend.user.repository.UserSettingRepository;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;

@Service
public class AuthService {

    static final Duration PENDING_REGISTRATION_TTL = Duration.ofDays(1);
    static final Duration CHALLENGE_TTL = Duration.ofMinutes(5);

    private final UserRepository users;
    private final UserSettingRepository settings;
    private final PendingRegistrationRepository pending;
    private final LoginChallengeRepository challenges;
    private final TwoFactorRepository twoFactor;
    private final VerificationCodeService codes;
    private final RefreshTokenService refreshTokens;
    private final JwtService jwt;
    private final UserViews views;
    private final PasswordEncoder encoder;
    private final MailService mail;
    private final Clock clock;
    private final String dummyHash;

    public AuthService(UserRepository users, UserSettingRepository settings, PendingRegistrationRepository pending,
                       LoginChallengeRepository challenges, TwoFactorRepository twoFactor,
                       VerificationCodeService codes, RefreshTokenService refreshTokens, JwtService jwt,
                       UserViews views, PasswordEncoder encoder, MailService mail, Clock clock) {
        this.users = users;
        this.settings = settings;
        this.pending = pending;
        this.challenges = challenges;
        this.twoFactor = twoFactor;
        this.codes = codes;
        this.refreshTokens = refreshTokens;
        this.jwt = jwt;
        this.views = views;
        this.encoder = encoder;
        this.mail = mail;
        this.clock = clock;
        this.dummyHash = encoder.encode("timing-equaliser");
    }

    public record Session(AuthResponse body, String refreshToken, boolean rememberMe) implements LoginResult {
    }

    public record Challenge(String challengeId) implements LoginResult {
    }

    public sealed interface LoginResult permits Session, Challenge {
    }

    @Transactional
    public void register(RegisterRequest request) {
        String name = Inputs.name(request.name());
        String email = Inputs.email(request.email());
        PasswordPolicy.check(request.password(), "password");
        if (users.existsByEmail(email)) {
            throw emailTaken();
        }
        PendingRegistration registration = pending.findById(email).orElseGet(PendingRegistration::new);
        registration.setEmail(email);
        registration.setName(name);
        registration.setPasswordHash(encoder.encode(request.password()));
        registration.setExpiresAt(clock.instant().plus(PENDING_REGISTRATION_TTL));
        pending.save(registration);
        sendRegistrationCode(email);
    }

    // Answers the same whether or not a sign-up is waiting, so it reveals nothing about an address.
    @Transactional
    public void resendCode(String rawEmail) {
        String email = Inputs.email(rawEmail);
        pending.findById(email)
                .filter(registration -> registration.getExpiresAt().isAfter(clock.instant()))
                .ifPresent(registration -> sendRegistrationCode(email));
    }

    @Transactional(noRollbackFor = ApiException.class)
    public Session verify(String rawEmail, String code) {
        String email = Inputs.email(rawEmail);
        codes.consume(email, VerificationCodeType.VERIFY_EMAIL, code);
        PendingRegistration registration = pending.findById(email)
                .filter(r -> r.getExpiresAt().isAfter(clock.instant()))
                .orElseThrow(() -> new BadRequestException("That code has expired. Request a new one.", "code")
                        .withCode("EXPIRED_CODE"));
        if (users.existsByEmail(email)) {
            pending.delete(registration);
            throw emailTaken();
        }
        User user = createAccount(registration.getName(), email, registration.getPasswordHash());
        pending.delete(registration);
        return startSession(user, false);
    }

    @Transactional
    public LoginResult login(LoginRequest request) {
        String email = request.email() == null ? "" : request.email().trim();
        User user = users.findByEmail(email).orElse(null);
        String password = request.password() == null ? "" : request.password();
        // Hash something even for an unknown address, so the response time does not tell.
        String hash = user != null && user.getPasswordHash() != null ? user.getPasswordHash() : dummyHash;
        boolean matches = encoder.matches(password, hash);
        if (user == null || user.isDeleted() || user.getPasswordHash() == null || !matches) {
            throw new BadRequestException("Incorrect email or password.", "password").withCode("INVALID_CREDENTIALS");
        }
        return signIn(user, request.remembered());
    }

    // The password, or Google, has already vouched for the user; 2FA still applies.
    LoginResult signIn(User user, boolean rememberMe) {
        if (twoFactor.isEnabled(user.getId())) {
            LoginChallenge challenge = new LoginChallenge();
            challenge.setUser(user);
            challenge.setRememberMe(rememberMe);
            challenge.setExpiresAt(clock.instant().plus(CHALLENGE_TTL));
            challenges.save(challenge);
            return new Challenge(challenge.getId());
        }
        return startSession(user, rememberMe);
    }

    User createAccount(String name, String email, String passwordHash) {
        User user = new User();
        user.setName(name);
        user.setEmail(email);
        user.setPasswordHash(passwordHash);
        users.saveAndFlush(user);
        UserSetting userSettings = new UserSetting();
        userSettings.setUser(user);
        settings.save(userSettings);
        return user;
    }

    @Transactional(noRollbackFor = ApiException.class)
    public Session refresh(String refreshToken) {
        RefreshTokenService.Rotation rotation = refreshTokens.rotate(refreshToken);
        AuthResponse body = new AuthResponse(jwt.issue(rotation.user(), rotation.authTime()), jwt.ttlSeconds(),
                views.me(rotation.user()));
        return new Session(body, rotation.raw(), rotation.rememberMe());
    }

    @Transactional
    public void logout(String refreshToken) {
        refreshTokens.revoke(refreshToken);
    }

    // A real sign-in: password, 2FA or Google. Sets auth_time to now.
    Session startSession(User user, boolean rememberMe) {
        Instant now = clock.instant();
        String refresh = refreshTokens.create(user, rememberMe, now);
        AuthResponse body = new AuthResponse(jwt.issue(user, now), jwt.ttlSeconds(), views.me(user));
        return new Session(body, refresh, rememberMe);
    }

    private void sendRegistrationCode(String email) {
        String code = codes.issue(email, VerificationCodeType.VERIFY_EMAIL, null);
        mail.sendCode(email, "confirm your email", code);
    }

    private static ApiException emailTaken() {
        return new ConflictException("An account with this email already exists. Sign in instead.", "email")
                .withCode("EMAIL_TAKEN");
    }
}
