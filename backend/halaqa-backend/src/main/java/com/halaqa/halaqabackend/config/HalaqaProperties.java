package com.halaqa.halaqabackend.config;

import org.springframework.boot.context.properties.ConfigurationProperties;

@ConfigurationProperties("halaqa")
public record HalaqaProperties(String frontendUrl, String mailFrom, String fileStorageDir, String totpEncKey, Jwt jwt) {

    public record Jwt(String secret, int accessTtlSeconds) {
    }
}
