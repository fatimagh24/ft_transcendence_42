package com.halaqa.halaqabackend.file.event;

// A file added to the Files panel, for the FILE_ADDED notification (§10.3).
public record FileAdded(String groupId, String fileId, String actorId) {
}
