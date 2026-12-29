package com.halaqa.halaqabackend.auth.dto;

import java.time.Instant;

// The frontend mock's shape: one row per provider, connected or not.
public record LinkedAccountResponse(String provider, boolean connected, String email, Instant connectedAt) {
}
