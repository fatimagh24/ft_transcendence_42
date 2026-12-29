package com.halaqa.halaqabackend.support;

import com.sun.net.httpserver.HttpExchange;
import com.sun.net.httpserver.HttpServer;
import org.springframework.beans.factory.DisposableBean;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.context.annotation.Bean;
import org.springframework.test.context.DynamicPropertyRegistrar;
import tools.jackson.databind.json.JsonMapper;

import java.io.IOException;
import java.io.OutputStream;
import java.net.InetSocketAddress;
import java.net.URLDecoder;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.Base64;
import java.util.HashMap;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

// Stands in for Google's token endpoint: a code registered with accept() comes back as an ID token.
public class GoogleStub implements DisposableBean {

    public static final String CLIENT_ID = "test-client";

    private final HttpServer server;
    private final JsonMapper json = JsonMapper.builder().build();
    private final Map<String, Map<String, Object>> codes = new ConcurrentHashMap<>();
    private volatile Map<String, String> lastForm = Map.of();

    public GoogleStub() throws IOException {
        server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        server.createContext("/token", this::token);
        server.start();
    }

    @TestConfiguration(proxyBeanMethods = false)
    public static class Config {

        @Bean
        GoogleStub googleStub() throws IOException {
            return new GoogleStub();
        }

        @Bean
        DynamicPropertyRegistrar googleStubProperties(GoogleStub stub) {
            return registry -> {
                registry.add("halaqa.google.client-id", () -> CLIENT_ID);
                registry.add("halaqa.google.client-secret", () -> "test-secret");
                registry.add("halaqa.google.token-uri", stub::tokenUri);
            };
        }
    }

    @Override
    public void destroy() {
        server.stop(0);
    }

    public String tokenUri() {
        return "http://127.0.0.1:" + server.getAddress().getPort() + "/token";
    }

    public Map<String, String> lastForm() {
        return lastForm;
    }

    public void accept(String code, String subject, String email, boolean verified, String name) {
        Map<String, Object> claims = new HashMap<>();
        claims.put("iss", "https://accounts.google.com");
        claims.put("aud", CLIENT_ID);
        claims.put("exp", Instant.now().plusSeconds(3600).getEpochSecond());
        claims.put("sub", subject);
        claims.put("email", email);
        claims.put("email_verified", verified);
        claims.put("name", name);
        codes.put(code, claims);
    }

    public void acceptForOtherClient(String code, String subject, String email) {
        accept(code, subject, email, true, "Someone");
        codes.get(code).put("aud", "another-client");
    }

    private void token(HttpExchange exchange) throws IOException {
        Map<String, String> form = new HashMap<>();
        for (String pair : new String(exchange.getRequestBody().readAllBytes(), StandardCharsets.UTF_8).split("&")) {
            int eq = pair.indexOf('=');
            if (eq > 0) {
                form.put(URLDecoder.decode(pair.substring(0, eq), StandardCharsets.UTF_8),
                        URLDecoder.decode(pair.substring(eq + 1), StandardCharsets.UTF_8));
            }
        }
        lastForm = form;
        Map<String, Object> claims = codes.remove(form.getOrDefault("code", ""));
        byte[] body;
        int status;
        if (claims == null) {
            status = 400;
            body = "{\"error\":\"invalid_grant\"}".getBytes(StandardCharsets.UTF_8);
        } else {
            status = 200;
            Base64.Encoder b64 = Base64.getUrlEncoder().withoutPadding();
            String idToken = b64.encodeToString("{\"alg\":\"RS256\"}".getBytes(StandardCharsets.UTF_8)) + "."
                    + b64.encodeToString(json.writeValueAsBytes(claims)) + ".sig";
            body = json.writeValueAsBytes(Map.of("access_token", "at", "id_token", idToken, "token_type", "Bearer"));
        }
        exchange.getResponseHeaders().add("Content-Type", "application/json");
        exchange.sendResponseHeaders(status, body.length);
        try (OutputStream out = exchange.getResponseBody()) {
            out.write(body);
        }
    }
}
