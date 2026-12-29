package com.halaqa.halaqabackend.auth.dto;

public record ResetPasswordRequest(String resetToken, String newPassword) {
}
