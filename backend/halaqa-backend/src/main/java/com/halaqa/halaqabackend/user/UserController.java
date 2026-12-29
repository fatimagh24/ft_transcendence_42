package com.halaqa.halaqabackend.user;

import com.halaqa.halaqabackend.security.AuthUser;
import com.halaqa.halaqabackend.user.dto.MeResponse;
import com.halaqa.halaqabackend.user.dto.PinsRequest;
import com.halaqa.halaqabackend.user.dto.PinsResponse;
import com.halaqa.halaqabackend.user.dto.UserProfileResponse;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.core.io.Resource;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;
import tools.jackson.databind.JsonNode;

import java.time.Duration;

@RestController
public class UserController {

    private final ProfileService profiles;
    private final AvatarService avatars;

    public UserController(ProfileService profiles, AvatarService avatars) {
        this.profiles = profiles;
        this.avatars = avatars;
    }

    @GetMapping("/api/me")
    public MeResponse me(@AuthenticationPrincipal AuthUser me) {
        return profiles.me(me.id());
    }

    @PatchMapping("/api/me")
    public MeResponse update(@AuthenticationPrincipal AuthUser me, @RequestBody JsonNode body) {
        return profiles.update(me.id(), body);
    }

    @GetMapping("/api/users/{id}")
    public UserProfileResponse profile(@AuthenticationPrincipal AuthUser me, @PathVariable String id) {
        return profiles.profile(me.id(), id);
    }

    @PutMapping("/api/me/pins")
    public PinsResponse pins(@AuthenticationPrincipal AuthUser me, @RequestBody PinsRequest request) {
        return new PinsResponse(profiles.setPins(me.id(), request.groupIds()));
    }

    @PostMapping("/api/me/avatar")
    public MeResponse uploadAvatar(@AuthenticationPrincipal AuthUser me, @RequestParam(value = "file", required = false) MultipartFile file) {
        return avatars.upload(me.id(), file);
    }

    @DeleteMapping("/api/me/avatar")
    public MeResponse removeAvatar(@AuthenticationPrincipal AuthUser me) {
        return avatars.remove(me.id());
    }

    // Names are random and a new upload gets a new name, so the bytes behind one never change.
    @GetMapping("/api/avatars/{name}")
    public ResponseEntity<Resource> avatar(@PathVariable String name) {
        AvatarService.Avatar avatar = avatars.load(name);
        return ResponseEntity.ok()
                .contentType(avatar.type())
                .cacheControl(CacheControl.maxAge(Duration.ofDays(365)).cachePublic().immutable())
                .body(avatar.bytes());
    }
}
