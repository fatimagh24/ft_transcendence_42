package com.halaqa.halaqabackend.auth.dto;

public record TwoFactorChallengeResponse(boolean twoFactorRequired, String challengeId) {

    public TwoFactorChallengeResponse(String challengeId) {
        this(true, challengeId);
    }
}
