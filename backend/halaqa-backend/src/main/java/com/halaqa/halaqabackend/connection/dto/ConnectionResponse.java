package com.halaqa.halaqabackend.connection.dto;

import com.halaqa.halaqabackend.common.dto.Person;
import com.halaqa.halaqabackend.user.entity.Presence;

import java.time.Instant;

public record ConnectionResponse(Person user, String tagline, Presence presence, Instant connectedAt) {
}
