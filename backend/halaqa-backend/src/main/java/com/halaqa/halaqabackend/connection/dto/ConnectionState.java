package com.halaqa.halaqabackend.connection.dto;

// §2.2: requestId is set only for PENDING_IN / PENDING_OUT.
public record ConnectionState(ConnectionStatus status, String requestId) {

    public static final ConnectionState NONE = new ConnectionState(ConnectionStatus.NONE, null);
    public static final ConnectionState CONNECTED = new ConnectionState(ConnectionStatus.CONNECTED, null);
}
