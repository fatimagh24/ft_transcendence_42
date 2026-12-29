package com.halaqa.halaqabackend.auth.dto;

import com.halaqa.halaqabackend.user.dto.MeResponse;

public record AuthResponse(String token, int expiresIn, MeResponse user) {
}
