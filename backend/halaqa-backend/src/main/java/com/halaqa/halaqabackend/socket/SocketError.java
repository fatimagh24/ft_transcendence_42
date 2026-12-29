package com.halaqa.halaqabackend.socket;

import com.fasterxml.jackson.annotation.JsonInclude;

// A refused SEND, on /user/queue/errors of the session that sent it: the §1.6 error plus the HTTP-like
// status and the clientId, so the client can fail the right optimistic bubble.
@JsonInclude(JsonInclude.Include.NON_NULL)
public record SocketError(String message, String field, String code, int status, String clientId) {
}
