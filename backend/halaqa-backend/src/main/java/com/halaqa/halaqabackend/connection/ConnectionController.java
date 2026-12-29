package com.halaqa.halaqabackend.connection;

import com.halaqa.halaqabackend.connection.dto.ConnectionRequestResponse;
import com.halaqa.halaqabackend.connection.dto.ConnectionRequestsResponse;
import com.halaqa.halaqabackend.connection.dto.ConnectionResponse;
import com.halaqa.halaqabackend.connection.dto.RemovedConnectionResponse;
import com.halaqa.halaqabackend.group.dto.IdResponse;
import com.halaqa.halaqabackend.group.dto.UserIdRequest;
import com.halaqa.halaqabackend.security.AuthUser;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

@RestController
public class ConnectionController {

    private final ConnectionService connections;

    public ConnectionController(ConnectionService connections) {
        this.connections = connections;
    }

    @GetMapping("/api/me/connections")
    public List<ConnectionResponse> connections(@AuthenticationPrincipal AuthUser me) {
        return connections.connections(me.id());
    }

    @GetMapping("/api/me/connections/requests")
    public ConnectionRequestsResponse requests(@AuthenticationPrincipal AuthUser me) {
        return connections.requests(me.id());
    }

    @PostMapping("/api/me/connections/requests")
    @ResponseStatus(HttpStatus.CREATED)
    public ConnectionRequestResponse send(@AuthenticationPrincipal AuthUser me, @RequestBody UserIdRequest request) {
        return connections.send(me.id(), request.userId());
    }

    @PostMapping("/api/me/connections/requests/{rid}/accept")
    public ConnectionResponse accept(@AuthenticationPrincipal AuthUser me, @PathVariable String rid) {
        return connections.accept(me.id(), rid);
    }

    @PostMapping("/api/me/connections/requests/{rid}/decline")
    public IdResponse decline(@AuthenticationPrincipal AuthUser me, @PathVariable String rid) {
        return connections.decline(me.id(), rid);
    }

    @DeleteMapping("/api/me/connections/requests/{rid}")
    public IdResponse cancel(@AuthenticationPrincipal AuthUser me, @PathVariable String rid) {
        return connections.cancel(me.id(), rid);
    }

    @DeleteMapping("/api/me/connections/{userId}")
    public RemovedConnectionResponse remove(@AuthenticationPrincipal AuthUser me, @PathVariable String userId) {
        return connections.remove(me.id(), userId);
    }
}
