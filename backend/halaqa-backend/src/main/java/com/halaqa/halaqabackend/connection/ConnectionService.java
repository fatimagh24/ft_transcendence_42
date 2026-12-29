package com.halaqa.halaqabackend.connection;

import com.halaqa.halaqabackend.common.exception.BadRequestException;
import com.halaqa.halaqabackend.common.exception.ConflictException;
import com.halaqa.halaqabackend.common.exception.ForbiddenException;
import com.halaqa.halaqabackend.common.exception.NotFoundException;
import com.halaqa.halaqabackend.connection.dto.ConnectionRequestResponse;
import com.halaqa.halaqabackend.connection.dto.ConnectionRequestsResponse;
import com.halaqa.halaqabackend.connection.dto.ConnectionResponse;
import com.halaqa.halaqabackend.connection.dto.ConnectionState;
import com.halaqa.halaqabackend.connection.dto.RemovedConnectionResponse;
import com.halaqa.halaqabackend.connection.entity.Connection;
import com.halaqa.halaqabackend.connection.entity.ConnectionId;
import com.halaqa.halaqabackend.connection.entity.ConnectionRequest;
import com.halaqa.halaqabackend.connection.event.ConnectionEvents;
import com.halaqa.halaqabackend.connection.repository.ConnectionRepository;
import com.halaqa.halaqabackend.connection.repository.ConnectionRequestRepository;
import com.halaqa.halaqabackend.group.dto.IdResponse;
import com.halaqa.halaqabackend.user.PersonFactory;
import com.halaqa.halaqabackend.user.PresenceService;
import com.halaqa.halaqabackend.user.entity.User;
import com.halaqa.halaqabackend.user.repository.UserRepository;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.List;

@Service
public class ConnectionService {

    private final ConnectionRepository connections;
    private final ConnectionRequestRepository requests;
    private final ConnectionLookup lookup;
    private final UserRepository users;
    private final PresenceService presence;
    private final ApplicationEventPublisher events;

    public ConnectionService(ConnectionRepository connections, ConnectionRequestRepository requests, ConnectionLookup lookup,
                             UserRepository users, PresenceService presence, ApplicationEventPublisher events) {
        this.connections = connections;
        this.requests = requests;
        this.lookup = lookup;
        this.users = users;
        this.presence = presence;
        this.events = events;
    }

    @Transactional(readOnly = true)
    public List<ConnectionResponse> connections(String userId) {
        return connections.findAllOf(userId).stream()
                .map(c -> view(other(c, userId), c.getCreatedAt()))
                .toList();
    }

    @Transactional(readOnly = true)
    public ConnectionRequestsResponse requests(String userId) {
        List<ConnectionRequest> all = requests.findAllOf(userId);
        return new ConnectionRequestsResponse(
                all.stream().filter(r -> r.getToUser().getId().equals(userId)).map(r -> view(r, userId)).toList(),
                all.stream().filter(r -> r.getFromUser().getId().equals(userId)).map(r -> view(r, userId)).toList());
    }

    @Transactional
    public ConnectionRequestResponse send(String userId, String targetId) {
        if (targetId == null || targetId.isBlank()) {
            throw new BadRequestException("No person selected", "userId");
        }
        if (targetId.equals(userId)) {
            throw new BadRequestException("You cannot connect with yourself", "userId");
        }
        // Both people locked, so two crossing requests can't both be stored: the second sees the first.
        List<User> pair = users.lockAll(List.of(userId, targetId));
        User me = pair.stream().filter(u -> u.getId().equals(userId)).findFirst().orElseThrow();
        User target = pair.stream().filter(u -> u.getId().equals(targetId) && !u.isDeleted()).findFirst()
                .orElseThrow(() -> new NotFoundException("User not found.", "userId"));

        ConnectionState state = lookup.between(userId, targetId);
        switch (state.status()) {
            case CONNECTED -> throw new ConflictException("You are already connected", "status");
            case PENDING_OUT -> throw new ConflictException("Request already sent", "status");
            case PENDING_IN -> throw new ConflictException("This person already sent you a request — accept it instead", "status");
            case NONE -> {
            }
        }
        ConnectionRequest request = new ConnectionRequest();
        request.setFromUser(me);
        request.setToUser(target);
        requests.saveAndFlush(request);
        events.publishEvent(new ConnectionEvents.Requested(request.getId(), userId, targetId));
        return view(request, userId);
    }

    @Transactional
    public ConnectionResponse accept(String userId, String requestId) {
        ConnectionRequest request = incoming(userId, requestId, "You can only accept requests sent to you");
        User requester = request.getFromUser();
        requests.delete(request);
        Connection connection = new Connection();
        boolean meFirst = userId.compareTo(requester.getId()) < 0;
        connection.setId(meFirst ? new ConnectionId(userId, requester.getId()) : new ConnectionId(requester.getId(), userId));
        connection.setUserA(meFirst ? request.getToUser() : requester);
        connection.setUserB(meFirst ? requester : request.getToUser());
        // An assigned id makes save a merge: the stored copy (with its timestamp) is the one returned.
        Connection saved = connections.saveAndFlush(connection);
        events.publishEvent(new ConnectionEvents.Accepted(requester.getId(), userId));
        return view(requester, saved.getCreatedAt());
    }

    // Silent (§7): the other person is not told, and may ask again.
    @Transactional
    public IdResponse decline(String userId, String requestId) {
        requests.delete(incoming(userId, requestId, "You can only decline requests sent to you"));
        return new IdResponse(requestId);
    }

    @Transactional
    public IdResponse cancel(String userId, String requestId) {
        ConnectionRequest request = mine(userId, requestId);
        if (!request.getFromUser().getId().equals(userId)) {
            throw new ForbiddenException("You can only cancel requests you sent", "id");
        }
        requests.delete(request);
        return new IdResponse(requestId);
    }

    @Transactional
    public RemovedConnectionResponse remove(String userId, String otherId) {
        ConnectionId id = userId.compareTo(otherId) < 0 ? new ConnectionId(userId, otherId) : new ConnectionId(otherId, userId);
        Connection connection = connections.findById(id)
                .orElseThrow(() -> new NotFoundException("You are not connected with this person", "userId"));
        connections.delete(connection);
        return new RemovedConnectionResponse(otherId);
    }

    private ConnectionRequest incoming(String userId, String requestId, String refusal) {
        ConnectionRequest request = mine(userId, requestId);
        if (!request.getToUser().getId().equals(userId)) {
            throw new ForbiddenException(refusal, "id");
        }
        return request;
    }

    // A request between two other people is as unknown to you as one that doesn't exist.
    private ConnectionRequest mine(String userId, String requestId) {
        return requests.findWithUsers(requestId)
                .filter(r -> r.getFromUser().getId().equals(userId) || r.getToUser().getId().equals(userId))
                .orElseThrow(() -> new NotFoundException("Request not found", "id"));
    }

    private ConnectionResponse view(User other, Instant connectedAt) {
        return new ConnectionResponse(PersonFactory.from(other), tagline(other), presence.visible(other), connectedAt);
    }

    private ConnectionRequestResponse view(ConnectionRequest request, String userId) {
        boolean outgoing = request.getFromUser().getId().equals(userId);
        User other = outgoing ? request.getToUser() : request.getFromUser();
        return new ConnectionRequestResponse(request.getId(), PersonFactory.from(other), tagline(other), presence.visible(other),
                outgoing ? "OUTGOING" : "INCOMING", request.getCreatedAt());
    }

    private static User other(Connection connection, String userId) {
        return connection.getUserA().getId().equals(userId) ? connection.getUserB() : connection.getUserA();
    }

    private static String tagline(User user) {
        return user.getTagline() == null ? "" : user.getTagline();
    }
}
