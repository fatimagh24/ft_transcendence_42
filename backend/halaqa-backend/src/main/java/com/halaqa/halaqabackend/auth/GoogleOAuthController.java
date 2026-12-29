package com.halaqa.halaqabackend.auth;

import com.halaqa.halaqabackend.config.HalaqaProperties;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseCookie;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.CookieValue;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.servlet.support.ServletUriComponentsBuilder;
import org.springframework.web.util.UriComponentsBuilder;

@RestController
@RequestMapping("/api/auth/oauth/google")
public class GoogleOAuthController {

    static final String STATE_COOKIE = "halaqa_oauth_state";
    private static final String STATE_PATH = "/api/auth/oauth/google";

    private final GoogleSignInService google;
    private final RefreshCookie refreshCookie;
    private final HalaqaProperties properties;

    public GoogleOAuthController(GoogleSignInService google, RefreshCookie refreshCookie, HalaqaProperties properties) {
        this.google = google;
        this.refreshCookie = refreshCookie;
        this.properties = properties;
    }

    @GetMapping("/authorize")
    public ResponseEntity<Void> authorize(@RequestParam(required = false) String intent,
                                          @CookieValue(name = RefreshCookie.NAME, required = false) String refresh) {
        try {
            GoogleSignInService.Start start = google.start(intent, refresh, callbackUri());
            return ResponseEntity.status(HttpStatus.FOUND)
                    .header(HttpHeaders.LOCATION, start.redirectUrl())
                    .header(HttpHeaders.SET_COOKIE, stateCookie(start.state(), GoogleSignInService.STATE_TTL.toSeconds()).toString())
                    .build();
        } catch (GoogleSignInService.Refusal e) {
            return toFrontend(callback().queryParam("error", e.code()), e.intent(), null);
        }
    }

    @GetMapping("/callback")
    public ResponseEntity<Void> callback(@RequestParam(required = false) String state,
                                         @RequestParam(required = false) String code,
                                         @RequestParam(required = false) String error,
                                         @CookieValue(name = STATE_COOKIE, required = false) String stateCookie) {
        return switch (google.finish(state, stateCookie, code, error, callbackUri())) {
            case GoogleSignInService.Refused refused ->
                    toFrontend(callback().queryParam("error", refused.code()), refused.intent(), null);
            case GoogleSignInService.Linked linked ->
                    toFrontend(callback(), GoogleSignInService.LINK, null);
            case GoogleSignInService.SignedIn(AuthService.Challenge challenge) ->
                    toFrontend(callback().queryParam("challengeId", challenge.challengeId()), GoogleSignInService.LOGIN, null);
            case GoogleSignInService.SignedIn(AuthService.Session session) ->
                    toFrontend(callback(), GoogleSignInService.LOGIN,
                            refreshCookie.issue(session.refreshToken(), session.rememberMe()));
        };
    }

    private ResponseEntity<Void> toFrontend(UriComponentsBuilder target, String intent, ResponseCookie session) {
        if (GoogleSignInService.LINK.equals(intent)) {
            target.queryParam("intent", GoogleSignInService.LINK);
        }
        ResponseEntity.BodyBuilder response = ResponseEntity.status(HttpStatus.FOUND)
                .header(HttpHeaders.LOCATION, target.encode().build().toUriString())
                .header(HttpHeaders.SET_COOKIE, stateCookie("", 0).toString());
        if (session != null) {
            response.header(HttpHeaders.SET_COOKIE, session.toString());
        }
        return response.build();
    }

    private UriComponentsBuilder callback() {
        return UriComponentsBuilder.fromUriString(properties.frontendUrl()).path("/auth/callback");
    }

    private static String callbackUri() {
        return ServletUriComponentsBuilder.fromCurrentContextPath().path(STATE_PATH + "/callback").toUriString();
    }

    private static ResponseCookie stateCookie(String value, long maxAgeSeconds) {
        return ResponseCookie.from(STATE_COOKIE, value)
                .httpOnly(true)
                .secure(true)
                .sameSite("Lax")
                .path(STATE_PATH)
                .maxAge(maxAgeSeconds)
                .build();
    }
}
