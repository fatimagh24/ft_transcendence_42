package com.halaqa.halaqabackend.group.dto;

import com.halaqa.halaqabackend.group.entity.GroupRole;

// §2.3: role is null when not joined.
public record Membership(GroupRole role, boolean joined) {

    public static final Membership NONE = new Membership(null, false);
}
