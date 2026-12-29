package com.halaqa.halaqabackend.user.dto;

import com.halaqa.halaqabackend.user.entity.Link;
import com.halaqa.halaqabackend.user.entity.Presence;

import java.time.Instant;
import java.util.List;

public record MeResponse(
        String id,
        String name,
        String initials,
        String avatarUrl,
        boolean deleted,
        String email,
        String tagline,
        String bio,
        String university,
        String major,
        String year,
        List<String> skills,
        List<String> interests,
        List<String> goals,
        List<Link> links,
        boolean hasPassword,
        boolean twoFactorEnabled,
        Presence presence,
        List<String> pinnedGroupIds,
        String pendingEmail,
        Instant createdAt) {
}
