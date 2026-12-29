package com.halaqa.halaqabackend.auth.entity;

/** What a stored code or one-time token is for. */
public enum VerificationCodeType {
    VERIFY_EMAIL, RESET_PASSWORD, RESET_TOKEN, CHANGE_EMAIL, DELETE_ACCOUNT
}
