package com.halaqa.halaqabackend.group.dto;

import com.halaqa.halaqabackend.common.dto.Person;

public record LeaveResponse(String id, Person promoted, boolean deleted) {
}
