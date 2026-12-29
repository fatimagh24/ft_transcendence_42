package com.halaqa.halaqabackend.auth.dto;

// §10.2: any one proof the account has.
public record ChallengeRequest(String password, String totpCode, String emailCode) {
}
