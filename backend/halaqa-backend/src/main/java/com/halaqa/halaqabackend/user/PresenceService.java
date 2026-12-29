package com.halaqa.halaqabackend.user;

import com.halaqa.halaqabackend.user.entity.Presence;
import com.halaqa.halaqabackend.user.entity.User;
import org.springframework.stereotype.Service;

@Service
public class PresenceService {

    private final PresenceTracker tracker;

    public PresenceService(PresenceTracker tracker) {
        this.tracker = tracker;
    }

    // What everyone but the owner sees (§5.4): INVISIBLE and disconnected both read OFFLINE.
    public Presence visible(User user) {
        if (user.isDeleted() || user.getPresence() == Presence.INVISIBLE || !tracker.isOnline(user.getId())) {
            return Presence.OFFLINE;
        }
        return user.getPresence();
    }
}
