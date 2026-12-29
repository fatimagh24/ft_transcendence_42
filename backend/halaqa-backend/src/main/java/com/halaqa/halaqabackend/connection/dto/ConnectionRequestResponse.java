package com.halaqa.halaqabackend.connection.dto;

import com.halaqa.halaqabackend.common.dto.Person;
import com.halaqa.halaqabackend.user.entity.Presence;

import java.time.Instant;

// user is always the other person; direction says who asked (§7).
public record ConnectionRequestResponse(String id, Person user, String tagline, Presence presence, String direction,
                                        Instant requestedAt) {
}
