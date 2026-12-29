package com.halaqa.halaqabackend.group.dto;

import com.halaqa.halaqabackend.common.dto.Person;
import com.halaqa.halaqabackend.connection.dto.ConnectionState;

import java.time.Instant;

// §5.4, plus the §2.2 connection every row with a person carries.
public record JoinRequestResponse(String id, String groupId, Person user, String tagline, Instant requestedAt,
                                  ConnectionState connection) {
}
