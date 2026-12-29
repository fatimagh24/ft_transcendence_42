package com.halaqa.halaqabackend.connection.dto;

import java.util.List;

public record ConnectionRequestsResponse(List<ConnectionRequestResponse> incoming, List<ConnectionRequestResponse> outgoing) {
}
