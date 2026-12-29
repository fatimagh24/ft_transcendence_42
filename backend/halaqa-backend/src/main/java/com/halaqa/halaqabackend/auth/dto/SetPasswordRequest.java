package com.halaqa.halaqabackend.auth.dto;

public record SetPasswordRequest(String newPassword, String confirmPassword) {
}
