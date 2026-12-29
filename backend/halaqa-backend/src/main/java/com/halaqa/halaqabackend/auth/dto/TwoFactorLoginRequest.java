package com.halaqa.halaqabackend.auth.dto;

public record TwoFactorLoginRequest(String challengeId, String code) {
}
