package com.halaqa.halaqabackend.file.dto;

import com.halaqa.halaqabackend.common.dto.Person;
import com.halaqa.halaqabackend.file.entity.File;
import com.halaqa.halaqabackend.file.entity.FileSource;
import com.halaqa.halaqabackend.user.PersonFactory;

import java.time.Instant;

public record FileResponse(
        String id,
        String groupId,
        String name,
        long sizeBytes,
        String contentType,
        String url,
        Person uploadedBy,
        Instant uploadedAt,
        FileSource source) {

    public static FileResponse from(File file, String url) {
        return new FileResponse(file.getId(), file.getGroup().getId(), file.getName(), file.getSizeBytes(),
                file.getContentType(), url, PersonFactory.from(file.getUploadedBy()),
                file.getUploadedAt(), file.getSource());
    }
}
