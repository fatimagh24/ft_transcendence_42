package com.halaqa.halaqabackend.common.dto;

public record Person(String id, String name, String initials, String avatarUrl, boolean deleted) {
}
