package com.halaqa.halaqabackend.user.dto;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.halaqa.halaqabackend.connection.dto.ConnectionState;
import com.halaqa.halaqabackend.user.entity.Link;
import com.halaqa.halaqabackend.user.entity.Presence;

import java.time.Instant;
import java.util.List;

// §4.1 for another user: no hasPassword, twoFactorEnabled, pinnedGroupIds or pendingEmail;
// email only when this viewer may see it (left out of the JSON otherwise).
public record UserProfileResponse(
        String id,
        String name,
        String initials,
        String avatarUrl,
        boolean deleted,
        @JsonInclude(JsonInclude.Include.NON_NULL) String email,
        String tagline,
        String bio,
        String university,
        String major,
        String year,
        List<String> skills,
        List<String> interests,
        List<String> goals,
        List<Link> links,
        Presence presence,
        Instant createdAt,
        ConnectionState connection) {
}
