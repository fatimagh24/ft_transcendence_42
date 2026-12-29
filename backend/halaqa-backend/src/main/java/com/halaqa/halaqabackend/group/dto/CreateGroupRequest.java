package com.halaqa.halaqabackend.group.dto;

import java.util.List;

public record CreateGroupRequest(String name, String course, String category, String type, String membershipType,
                                 Integer maxMembers, String description, List<String> tags, String cover) {
}
