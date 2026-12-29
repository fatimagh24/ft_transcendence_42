package com.halaqa.halaqabackend.user;

import org.springframework.stereotype.Component;

import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;

// Open WebSocket sessions per user; a user with two tabs stays online until both close.
// Keyed by session id because Spring may report the same disconnect more than once.
@Component
public class PresenceTracker {

    private final Map<String, String> owners = new ConcurrentHashMap<>();
    private final Map<String, Set<String>> sessions = new ConcurrentHashMap<>();

    /** @return true when this was the user's first session (they just came online) */
    public boolean connected(String userId, String sessionId) {
        owners.put(sessionId, userId);
        boolean[] first = {false};
        sessions.compute(userId, (id, open) -> {
            Set<String> set = open == null ? ConcurrentHashMap.newKeySet() : open;
            first[0] = set.isEmpty();
            set.add(sessionId);
            return set;
        });
        return first[0];
    }

    /** @return the user, when this closed their last session (they just went offline) */
    public Optional<String> disconnected(String sessionId) {
        String userId = owners.remove(sessionId);
        if (userId == null) {
            return Optional.empty();
        }
        boolean[] last = {false};
        sessions.computeIfPresent(userId, (id, open) -> {
            open.remove(sessionId);
            last[0] = open.isEmpty();
            return open.isEmpty() ? null : open;
        });
        return last[0] ? Optional.of(userId) : Optional.empty();
    }

    public Set<String> sessionsOf(String userId) {
        Set<String> open = sessions.get(userId);
        return open == null ? Set.of() : Set.copyOf(open);
    }

    public Optional<String> userOf(String sessionId) {
        return Optional.ofNullable(owners.get(sessionId));
    }

    public boolean isOnline(String userId) {
        return sessions.containsKey(userId);
    }
}
