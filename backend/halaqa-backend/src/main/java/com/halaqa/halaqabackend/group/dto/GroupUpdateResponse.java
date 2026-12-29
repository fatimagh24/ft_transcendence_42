package com.halaqa.halaqabackend.group.dto;

import com.fasterxml.jackson.annotation.JsonUnwrapped;

import java.util.List;

// The group, plus who got in when it opened up (the mock's updateGroup shape).
public record GroupUpdateResponse(@JsonUnwrapped GroupResponse group, List<JoinRequestResponse> admitted, long stillPending) {
}
