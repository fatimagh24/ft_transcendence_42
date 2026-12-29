package com.halaqa.halaqabackend.user.entity;

/** Presence (§5.4). Users store ONLINE, IDLE, DND or INVISIBLE; OFFLINE is what others see for a disconnected or invisible user. */
public enum Presence {
    ONLINE, IDLE, DND, INVISIBLE, OFFLINE
}
