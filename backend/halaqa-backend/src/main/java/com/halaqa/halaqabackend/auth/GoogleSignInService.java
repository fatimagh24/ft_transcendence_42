package com.halaqa.halaqabackend.auth;

import com.halaqa.halaqabackend.auth.entity.LinkedAccount;
import com.halaqa.halaqabackend.auth.entity.OAuthState;
import com.halaqa.halaqabackend.auth.repository.LinkedAccountRepository;
import com.halaqa.halaqabackend.auth.repository.OAuthStateRepository;
import com.halaqa.halaqabackend.auth.repository.PendingRegistrationRepository;
import com.halaqa.halaqabackend.security.TokenHasher;
import com.halaqa.halaqabackend.user.entity.User;
import com.halaqa.halaqabackend.user.repository.UserRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.Locale;

import static com.halaqa.halaqabackend.auth.LinkedAccountService.GOOGLE;

// Sign-in and linking with Google (§3.2). Every failure ends as an error code on the frontend's
// /auth/callback, never as a JSON error: the user arrives here by browser navigation.
@Service
public class GoogleSignInService {

    static final Duration STATE_TTL = Duration.ofMinutes(10);
    public static final String LOGIN = "login";
    public static final String LINK = "link";

    private static final Logger log = LoggerFactory.getLogger(GoogleSignInService.class);

    private final GoogleClient google;
    private final OAuthStateRepository states;
    private final LinkedAccountRepository accounts;
    private final UserRepository users;
    private final PendingRegistrationRepository pending;
    private final RefreshTokenService refreshTokens;
    private final AuthService auth;
    private final Clock clock;

    public GoogleSignInService(GoogleClient google, OAuthStateRepository states, LinkedAccountRepository accounts,
                               UserRepository users, PendingRegistrationRepository pending,
                               RefreshTokenService refreshTokens, AuthService auth, Clock clock) {
        this.google = google;
        this.states = states;
        this.accounts = accounts;
        this.users = users;
        this.pending = pending;
        this.refreshTokens = refreshTokens;
        this.auth = auth;
        this.clock = clock;
    }

    public record Start(String redirectUrl, String state) {
    }

    public sealed interface Outcome permits SignedIn, Linked, Refused {
    }

    public record SignedIn(AuthService.LoginResult result) implements Outcome {
    }

    public record Linked() implements Outcome {
    }

    public record Refused(String code, String intent) implements Outcome {
    }

    public static class Refusal extends RuntimeException {

        private final String code;
        private final String intent;

        Refusal(String code, String intent) {
            super(code);
            this.code = code;
            this.intent = intent;
        }

        public String code() {
            return code;
        }

        public String intent() {
            return intent;
        }
    }

    @Transactional
    public Start start(String intent, String refreshCookie, String redirectUri) {
        if (!LOGIN.equals(intent) && !LINK.equals(intent)) {
            throw new Refusal("INVALID_INTENT", LOGIN);
        }
        if (!google.configured()) {
            throw new Refusal("NOT_CONFIGURED", intent);
        }
        User user = null;
        if (LINK.equals(intent)) {
            user = refreshTokens.owner(refreshCookie).orElseThrow(() -> new Refusal("NOT_SIGNED_IN", LINK));
        }
        Instant now = clock.instant();
        states.deleteExpired(now);
        String raw = TokenHasher.randomToken();
        OAuthState state = new OAuthState();
        state.setStateHash(TokenHasher.sha256(raw));
        state.setIntent(intent);
        state.setUser(user);
        state.setExpiresAt(now.plus(STATE_TTL));
        states.save(state);
        return new Start(google.authorizeUrl(raw, redirectUri), raw);
    }

    // The state must come back both in the URL and in this browser's cookie: a callback link
    // planted by someone else carries their state but not the victim's cookie.
    @Transactional
    public Outcome finish(String state, String stateCookie, String code, String error, String redirectUri) {
        OAuthState row = state == null ? null : states.findByHash(TokenHasher.sha256(state)).orElse(null);
        if (row == null) {
            return new Refused("EXPIRED_STATE", LOGIN);
        }
        states.delete(row);
        String intent = row.getIntent();
        if (!sameState(state, stateCookie) || row.getExpiresAt().isBefore(clock.instant())) {
            return new Refused("EXPIRED_STATE", intent);
        }
        if (error != null) {
            return new Refused("access_denied".equals(error) ? "CANCELLED" : "GOOGLE_FAILED", intent);
        }
        if (code == null || code.isBlank()) {
            return new Refused("GOOGLE_FAILED", intent);
        }
        GoogleClient.Identity identity;
        try {
            identity = google.exchange(code, redirectUri);
        } catch (GoogleClient.Failure e) {
            log.warn("Google sign-in failed: {}", e.getMessage());
            return new Refused("GOOGLE_FAILED", intent);
        }
        return LINK.equals(intent) ? link(row.getUser(), identity) : signIn(identity);
    }

    private Outcome signIn(GoogleClient.Identity identity) {
        LinkedAccount linked = accounts.findByProviderAndProviderUserId(GOOGLE, identity.subject()).orElse(null);
        if (linked != null) {
            User user = linked.getUser();
            if (user.isDeleted()) {
                return new Refused("GOOGLE_FAILED", LOGIN);
            }
            if (identity.email() != null) {
                linked.setEmail(identity.email().toLowerCase(Locale.ROOT));
            }
            return new SignedIn(auth.signIn(user, false));
        }
        if (identity.email() == null || !identity.emailVerified()) {
            return new Refused("EMAIL_UNVERIFIED", LOGIN);
        }
        String email = identity.email().toLowerCase(Locale.ROOT);
        User user = users.findByEmail(email).orElse(null);
        if (user != null) {
            if (user.isDeleted()) {
                return new Refused("GOOGLE_FAILED", LOGIN);
            }
            if (accounts.findForUser(user.getId(), GOOGLE).isPresent()) {
                return new Refused("ALREADY_LINKED", LOGIN);
            }
        } else {
            user = auth.createAccount(displayName(identity.name(), email), email, null);
            pending.findById(email).ifPresent(pending::delete);
        }
        save(user, identity);
        return new SignedIn(auth.signIn(user, false));
    }

    private Outcome link(User user, GoogleClient.Identity identity) {
        if (user == null || user.isDeleted()) {
            return new Refused("NOT_SIGNED_IN", LINK);
        }
        LinkedAccount existing = accounts.findByProviderAndProviderUserId(GOOGLE, identity.subject()).orElse(null);
        if (existing != null) {
            return existing.getUser().getId().equals(user.getId())
                    ? new Linked()
                    : new Refused("ALREADY_LINKED", LINK);
        }
        if (accounts.findForUser(user.getId(), GOOGLE).isPresent()) {
            return new Refused("ALREADY_LINKED", LINK);
        }
        save(user, identity);
        return new Linked();
    }

    private void save(User user, GoogleClient.Identity identity) {
        LinkedAccount account = new LinkedAccount();
        account.setUser(user);
        account.setProvider(GOOGLE);
        account.setProviderUserId(identity.subject());
        account.setEmail(identity.email() == null ? null : identity.email().toLowerCase(Locale.ROOT));
        accounts.save(account);
    }

    private static String displayName(String googleName, String email) {
        String name = googleName == null ? "" : googleName.trim();
        if (name.length() < Inputs.NAME_MIN) {
            name = email.substring(0, email.indexOf('@'));
        }
        return name.length() > Inputs.NAME_MAX ? name.substring(0, Inputs.NAME_MAX).trim() : name;
    }

    private static boolean sameState(String state, String cookie) {
        return cookie != null && MessageDigest.isEqual(state.getBytes(StandardCharsets.UTF_8),
                cookie.getBytes(StandardCharsets.UTF_8));
    }
}
