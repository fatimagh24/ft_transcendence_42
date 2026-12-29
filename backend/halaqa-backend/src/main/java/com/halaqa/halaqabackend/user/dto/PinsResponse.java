package com.halaqa.halaqabackend.user.dto;

import java.util.List;

public record PinsResponse(List<String> pinnedGroupIds) {
}
