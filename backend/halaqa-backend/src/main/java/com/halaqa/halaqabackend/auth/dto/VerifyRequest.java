package com.halaqa.halaqabackend.auth.dto;

public record VerifyRequest(String email, String code) {
}
