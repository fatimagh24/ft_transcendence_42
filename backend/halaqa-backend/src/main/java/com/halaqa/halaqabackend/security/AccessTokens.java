package com.halaqa.halaqabackend.security;

import com.halaqa.halaqabackend.user.repository.UserRepository;
import org.springframework.stereotype.Component;

import java.util.Optional;

// Turns an access token into the signed-in user, for the HTTP filter and the STOMP CONNECT alike.
@Component
public class AccessTokens {

    private final JwtService jwtService;
    private final UserRepository users;

    public AccessTokens(JwtService jwtService, UserRepository users) {
        this.jwtService = jwtService;
        this.users = users;
    }

    public Optional<AuthUser> authenticate(String token) {
        return verify(token).map(claims -> new AuthUser(claims.userId(), claims.authTime()));
    }

    // The claims of a token that is valid right now and belongs to a live account at its current tokenVersion.
    public Optional<JwtService.AccessClaims> verify(String token) {
        return jwtService.parse(token)
                .filter(claims -> users.findById(claims.userId())
                        .filter(user -> !user.isDeleted())
                        // a password change bumps tokenVersion, which kills every older token (§4.2)
                        .filter(user -> user.getTokenVersion() == claims.tokenVersion())
                        .isPresent());
    }
}
