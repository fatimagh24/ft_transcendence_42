package com.halaqa.halaqabackend.connection;

import com.halaqa.halaqabackend.connection.dto.ConnectionState;
import com.halaqa.halaqabackend.connection.dto.ConnectionStatus;
import com.halaqa.halaqabackend.connection.entity.ConnectionRequest;
import com.halaqa.halaqabackend.connection.repository.ConnectionRepository;
import com.halaqa.halaqabackend.connection.repository.ConnectionRequestRepository;
import com.halaqa.halaqabackend.user.entity.User;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.util.List;
import java.util.Map;
import java.util.Set;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class ConnectionLookupTest {

    @Mock ConnectionRepository connections;
    @Mock ConnectionRequestRepository requests;
    @InjectMocks ConnectionLookup lookup;

    @Test
    void everyStatusInTwoQueries() {
        when(requests.pendingAmong("me", Set.of("out", "in", "friend", "stranger")))
                .thenReturn(List.of(request("cr-1", "me", "out"), request("cr-2", "in", "me")));
        when(connections.connectedAmong("me", Set.of("out", "in", "friend", "stranger"))).thenReturn(List.of("friend"));

        Map<String, ConnectionState> states = lookup.among("me", List.of("out", "in", "friend", "stranger", "me"));

        assertThat(states.get("out")).isEqualTo(new ConnectionState(ConnectionStatus.PENDING_OUT, "cr-1"));
        assertThat(states.get("in")).isEqualTo(new ConnectionState(ConnectionStatus.PENDING_IN, "cr-2"));
        assertThat(states.get("friend")).isEqualTo(ConnectionState.CONNECTED);
        assertThat(states.get("stranger")).isEqualTo(ConnectionState.NONE);
        assertThat(states.get("me")).isEqualTo(ConnectionState.NONE);
    }

    @Test
    void onlyMyselfNeedsNoQuery() {
        assertThat(lookup.between("me", "me")).isEqualTo(ConnectionState.NONE);
        verifyNoInteractions(connections, requests);
    }

    private static ConnectionRequest request(String id, String from, String to) {
        ConnectionRequest request = new ConnectionRequest();
        request.setId(id);
        request.setFromUser(user(from));
        request.setToUser(user(to));
        return request;
    }

    private static User user(String id) {
        User user = new User();
        user.setId(id);
        return user;
    }
}
