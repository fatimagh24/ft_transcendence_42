package com.halaqa.halaqabackend.config;

import org.springframework.boot.context.properties.ConfigurationProperties;

@ConfigurationProperties("halaqa.google")
public record GoogleProperties(String clientId, String clientSecret, String authorizeUri, String tokenUri) {

    public boolean configured() {
        return clientId != null && !clientId.isBlank() && clientSecret != null && !clientSecret.isBlank();
    }
}
