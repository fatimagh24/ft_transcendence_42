package com.halaqa.halaqabackend.support.dto;

import java.time.Instant;
import java.util.List;

public record SupportResponse(String ticketId, String category, String message, List<String> attachmentNames,
                              Instant createdAt) {
}
