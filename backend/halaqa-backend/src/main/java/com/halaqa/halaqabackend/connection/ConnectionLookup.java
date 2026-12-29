package com.halaqa.halaqabackend.connection;

import com.halaqa.halaqabackend.connection.dto.ConnectionState;
import com.halaqa.halaqabackend.connection.dto.ConnectionStatus;
import com.halaqa.halaqabackend.connection.entity.ConnectionRequest;
import com.halaqa.halaqabackend.connection.repository.ConnectionRepository;
import com.halaqa.halaqabackend.connection.repository.ConnectionRequestRepository;
import org.springframework.stereotype.Service;

import java.util.Collection;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;

// The §2.2 connection object for many people at once: two queries, whatever the roster size.
@Service
public class ConnectionLookup {

    private final ConnectionRepository connections;
    private final ConnectionRequestRepository requests;

    public ConnectionLookup(ConnectionRepository connections, ConnectionRequestRepository requests) {
        this.connections = connections;
        this.requests = requests;
    }

    public ConnectionState between(String viewerId, String otherId) {
        return among(viewerId, List.of(otherId)).get(otherId);
    }

    public Map<String, ConnectionState> among(String viewerId, Collection<String> others) {
        Map<String, ConnectionState> states = new HashMap<>();
        Set<String> ids = new HashSet<>(others);
        ids.remove(viewerId);
        others.forEach(id -> states.put(id, ConnectionState.NONE));
        if (ids.isEmpty()) {
            return states;
        }
        for (ConnectionRequest request : requests.pendingAmong(viewerId, ids)) {
            boolean outgoing = request.getFromUser().getId().equals(viewerId);
            String other = outgoing ? request.getToUser().getId() : request.getFromUser().getId();
            states.put(other, new ConnectionState(outgoing ? ConnectionStatus.PENDING_OUT : ConnectionStatus.PENDING_IN,
                    request.getId()));
        }
        for (String other : connections.connectedAmong(viewerId, ids)) {
            states.put(other, ConnectionState.CONNECTED);
        }
        return states;
    }
}
