package com.halaqa.halaqabackend.group.dto;

import com.halaqa.halaqabackend.common.dto.Person;
import com.halaqa.halaqabackend.group.entity.Accent;
import com.halaqa.halaqabackend.group.entity.GroupCategory;
import com.halaqa.halaqabackend.group.entity.GroupType;
import com.halaqa.halaqabackend.group.entity.MembershipType;

import java.time.Instant;
import java.util.List;

public record GroupResponse(
        String id,
        String name,
        String course,
        GroupCategory category,
        GroupType type,
        MembershipType membershipType,
        long members,
        int maxMembers,
        Membership membership,
        Person leader,
        String description,
        List<String> tags,
        String cover,
        String initials,
        Accent accent,
        long pendingRequests,
        boolean pendingRequest,
        Instant createdAt,
        Instant lastActiveAt) {
}
