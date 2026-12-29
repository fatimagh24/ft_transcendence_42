package com.halaqa.halaqabackend.connection.event;

// For the CONNECTION notification (§10.3): a request arrived; yours was accepted.
public final class ConnectionEvents {

    private ConnectionEvents() {
    }

    public record Requested(String requestId, String fromUserId, String toUserId) {
    }

    public record Accepted(String requesterId, String accepterId) {
    }
}
