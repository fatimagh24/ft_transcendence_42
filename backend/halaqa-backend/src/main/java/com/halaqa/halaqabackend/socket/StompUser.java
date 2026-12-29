package com.halaqa.halaqabackend.socket;

import java.security.Principal;
import java.time.Instant;

// The socket's signed-in user, with the expiry of the token it connected with. getName() is the user id,
// which is what /user/queue/… destinations resolve.
public record StompUser(String id, Instant expiresAt) implements Principal {

    @Override
    public String getName() {
        return id;
    }
}
