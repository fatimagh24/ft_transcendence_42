package com.halaqa.halaqabackend.security;

import java.time.Instant;

public record AuthUser(String id, Instant authTime) {
}
