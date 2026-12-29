package com.halaqa.halaqabackend.auth;

import com.halaqa.halaqabackend.config.GoogleProperties;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Component;
import org.springframework.util.LinkedMultiValueMap;
import org.springframework.util.MultiValueMap;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;
import org.springframework.web.util.UriComponentsBuilder;
import tools.jackson.core.JacksonException;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

import java.nio.charset.StandardCharsets;
import java.time.Clock;
import java.util.Base64;
import java.util.Set;

@Component
public class GoogleClient {

    private static final Set<String> ISSUERS = Set.of("accounts.google.com", "https://accounts.google.com");

    private final GoogleProperties google;
    private final RestClient http;
    private final JsonMapper json;
    private final Clock clock;

    public GoogleClient(GoogleProperties google, JsonMapper json, Clock clock) {
        this.google = google;
        this.http = RestClient.create();
        this.json = json;
        this.clock = clock;
    }

    public record Identity(String subject, String email, boolean emailVerified, String name) {
    }

    public static class Failure extends RuntimeException {
        Failure(String message) {
            super(message);
        }
    }

    public boolean configured() {
        return google.configured();
    }

    public String authorizeUrl(String state, String redirectUri) {
        return UriComponentsBuilder.fromUriString(google.authorizeUri())
                .queryParam("client_id", google.clientId())
                .queryParam("redirect_uri", redirectUri)
                .queryParam("response_type", "code")
                .queryParam("scope", "openid email profile")
                .queryParam("state", state)
                .queryParam("prompt", "select_account")
                .encode()
                .build()
                .toUriString();
    }

    // The ID token comes straight from Google's token endpoint over TLS, authenticated with our secret,
    // so its claims can be read without checking the signature (OpenID Connect Core 3.1.3.7).
    public Identity exchange(String code, String redirectUri) {
        MultiValueMap<String, String> form = new LinkedMultiValueMap<>();
        form.add("code", code);
        form.add("client_id", google.clientId());
        form.add("client_secret", google.clientSecret());
        form.add("redirect_uri", redirectUri);
        form.add("grant_type", "authorization_code");
        JsonNode response;
        try {
            response = http.post().uri(google.tokenUri())
                    .contentType(MediaType.APPLICATION_FORM_URLENCODED)
                    .body(form)
                    .retrieve()
                    .body(JsonNode.class);
        } catch (RestClientException e) {
            throw new Failure("token exchange failed: " + e.getMessage());
        }
        if (response == null || !response.hasNonNull("id_token")) {
            throw new Failure("no id_token in the token response");
        }
        return identity(response.get("id_token").asString());
    }

    private Identity identity(String idToken) {
        String[] parts = idToken.split("\\.");
        if (parts.length < 2) {
            throw new Failure("malformed id_token");
        }
        JsonNode claims;
        try {
            claims = json.readTree(new String(Base64.getUrlDecoder().decode(parts[1]), StandardCharsets.UTF_8));
        } catch (IllegalArgumentException | JacksonException e) {
            throw new Failure("unreadable id_token");
        }
        if (!ISSUERS.contains(claims.path("iss").asString(""))
                || !google.clientId().equals(claims.path("aud").asString(""))
                || claims.path("exp").asLong(0) < clock.instant().getEpochSecond()
                || claims.path("sub").asString("").isBlank()) {
            throw new Failure("id_token claims do not match this client");
        }
        return new Identity(claims.get("sub").asString(), claims.path("email").asString(null),
                claims.path("email_verified").asBoolean(false), claims.path("name").asString(null));
    }
}
