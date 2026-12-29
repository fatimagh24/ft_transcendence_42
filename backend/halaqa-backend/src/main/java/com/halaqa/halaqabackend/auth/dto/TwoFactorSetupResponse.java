package com.halaqa.halaqabackend.auth.dto;

import java.util.List;

public record TwoFactorSetupResponse(String secret, String otpauthUrl, List<String> recoveryCodes) {
}
