package com.halaqa.halaqabackend.user;

import com.halaqa.halaqabackend.common.ImageFormats;
import com.halaqa.halaqabackend.common.exception.BadRequestException;
import com.halaqa.halaqabackend.common.exception.NotFoundException;
import com.halaqa.halaqabackend.storage.FileStorage;
import com.halaqa.halaqabackend.user.dto.MeResponse;
import com.halaqa.halaqabackend.user.entity.User;
import org.springframework.core.io.Resource;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;

import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.io.UncheckedIOException;
import java.util.UUID;
import java.util.regex.Pattern;

@Service
public class AvatarService {

    static final long MAX_BYTES = 2L * 1024 * 1024;
    static final String URL_PREFIX = "/api/avatars/";
    private static final String DIR = "avatars/";
    private static final Pattern NAME = Pattern.compile("^[0-9a-f-]{36}\\.(png|jpg|webp)$");

    private final ProfileService profiles;
    private final UserViews views;
    private final FileStorage storage;

    public AvatarService(ProfileService profiles, UserViews views, FileStorage storage) {
        this.profiles = profiles;
        this.views = views;
        this.storage = storage;
    }

    public record Avatar(Resource bytes, MediaType type) {
    }

    @Transactional
    public MeResponse upload(String userId, MultipartFile file) {
        User user = profiles.current(userId);
        if (file == null || file.isEmpty()) {
            throw new BadRequestException("Choose an image to upload.", "file");
        }
        if (file.getSize() > MAX_BYTES) {
            throw new BadRequestException("Avatar must be under 2 MB.", "file");
        }
        byte[] bytes = read(file);
        String extension = extensionOf(bytes);
        String name = UUID.randomUUID() + "." + extension;
        storage.write(DIR + name, new ByteArrayInputStream(bytes));
        deleteStored(user.getAvatarUrl());
        user.setAvatarUrl(URL_PREFIX + name);
        return views.me(user);
    }

    @Transactional
    public MeResponse remove(String userId) {
        User user = profiles.current(userId);
        deleteStored(user.getAvatarUrl());
        user.setAvatarUrl(null);
        return views.me(user);
    }

    public Avatar load(String name) {
        if (!NAME.matcher(name).matches() || !storage.exists(DIR + name)) {
            throw new NotFoundException("Avatar not found.");
        }
        MediaType type = switch (name.substring(name.lastIndexOf('.') + 1)) {
            case "png" -> MediaType.IMAGE_PNG;
            case "jpg" -> MediaType.IMAGE_JPEG;
            default -> MediaType.parseMediaType("image/webp");
        };
        return new Avatar(storage.read(DIR + name), type);
    }

    static String extensionOf(byte[] bytes) {
        return ImageFormats.extensionOf(bytes)
                .orElseThrow(() -> new BadRequestException("Avatar must be a PNG, JPG or WebP image.", "file"));
    }

    private void deleteStored(String avatarUrl) {
        if (avatarUrl != null && avatarUrl.startsWith(URL_PREFIX)) {
            String name = avatarUrl.substring(URL_PREFIX.length());
            if (NAME.matcher(name).matches()) {
                storage.delete(DIR + name);
            }
        }
    }

    private static byte[] read(MultipartFile file) {
        try {
            return file.getBytes();
        } catch (IOException e) {
            throw new UncheckedIOException(e);
        }
    }
}
