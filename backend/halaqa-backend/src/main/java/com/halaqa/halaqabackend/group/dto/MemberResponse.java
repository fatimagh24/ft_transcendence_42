package com.halaqa.halaqabackend.group.dto;

import com.halaqa.halaqabackend.common.dto.Person;
import com.halaqa.halaqabackend.connection.dto.ConnectionState;
import com.halaqa.halaqabackend.group.entity.GroupRole;
import com.halaqa.halaqabackend.user.entity.Presence;

import java.time.Instant;

public record MemberResponse(Person user, GroupRole role, Instant joined, Presence presence, ConnectionState connection) {
}
