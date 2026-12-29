package com.halaqa.halaqabackend.connection;

import com.halaqa.halaqabackend.common.exception.ApiException;
import com.halaqa.halaqabackend.connection.entity.ConnectionId;
import com.halaqa.halaqabackend.connection.entity.ConnectionRequest;
import com.halaqa.halaqabackend.connection.repository.ConnectionRepository;
import com.halaqa.halaqabackend.connection.repository.ConnectionRequestRepository;
import com.halaqa.halaqabackend.user.PresenceService;
import com.halaqa.halaqabackend.user.entity.User;
import com.halaqa.halaqabackend.user.repository.UserRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.http.HttpStatus;

import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class ConnectionServiceTest {

    @Mock
    private ConnectionRepository connections;
    @Mock
    private ConnectionRequestRepository requests;
    @Mock
    private ConnectionLookup lookup;
    @Mock
    private UserRepository users;
    @Mock
    private PresenceService presence;
    @Mock
    private ApplicationEventPublisher events;

    private ConnectionService service;

    @BeforeEach
    void setUp() {
        service = new ConnectionService(connections, requests, lookup, users, presence, events);
    }

    @Test
    void theSenderCannotAcceptTheirOwnRequest() {
        when(requests.findWithUsers("r-1")).thenReturn(Optional.of(request("u-me", "u-other")));

        assertThatThrownBy(() -> service.accept("u-me", "r-1"))
                .isInstanceOfSatisfying(ApiException.class, e -> {
                    assertThat(e.getStatus()).isEqualTo(HttpStatus.FORBIDDEN);
                    assertThat(e.getField()).isEqualTo("id");
                });
        verify(requests, never()).delete(any());
        verifyNoInteractions(connections, events);
    }

    @Test
    void someoneElsesRequestLooksLikeNoRequest() {
        when(requests.findWithUsers("r-1")).thenReturn(Optional.of(request("u-a", "u-b")));

        assertThatThrownBy(() -> service.decline("u-me", "r-1"))
                .isInstanceOfSatisfying(ApiException.class, e -> assertThat(e.getStatus()).isEqualTo(HttpStatus.NOT_FOUND));
        verify(requests, never()).delete(any());
    }

    @Test
    void removingSomeoneYouAreNotConnectedToIsA404AndBothOrdersAreTheSameRow() {
        when(connections.findById(new ConnectionId("u-a", "u-b"))).thenReturn(Optional.empty());

        assertThatThrownBy(() -> service.remove("u-b", "u-a"))
                .isInstanceOfSatisfying(ApiException.class, e -> assertThat(e.getField()).isEqualTo("userId"));
        verify(connections, never()).delete(any());
    }

    @Test
    void yourselfIsRefusedBeforeAnythingIsLocked() {
        assertThatThrownBy(() -> service.send("u-me", "u-me"))
                .isInstanceOfSatisfying(ApiException.class, e -> assertThat(e.getStatus()).isEqualTo(HttpStatus.BAD_REQUEST));
        verifyNoInteractions(users, requests);
    }

    private static ConnectionRequest request(String from, String to) {
        ConnectionRequest request = new ConnectionRequest();
        request.setId("r-1");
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
