package com.halaqa.halaqabackend.user;

import com.halaqa.halaqabackend.security.AuthUser;
import com.halaqa.halaqabackend.user.dto.SettingsResponse;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import tools.jackson.databind.JsonNode;

@RestController
@RequestMapping("/api/me/settings")
public class SettingsController {

    private final SettingsService settings;

    public SettingsController(SettingsService settings) {
        this.settings = settings;
    }

    @GetMapping
    public SettingsResponse get(@AuthenticationPrincipal AuthUser me) {
        return settings.get(me.id());
    }

    @PatchMapping
    public SettingsResponse update(@AuthenticationPrincipal AuthUser me, @RequestBody JsonNode body) {
        return settings.update(me.id(), body);
    }
}
