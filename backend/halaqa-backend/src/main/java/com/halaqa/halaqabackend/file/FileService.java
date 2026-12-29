package com.halaqa.halaqabackend.file;

import com.halaqa.halaqabackend.common.exception.BadRequestException;
import com.halaqa.halaqabackend.common.exception.ConflictException;
import com.halaqa.halaqabackend.common.exception.ForbiddenException;
import com.halaqa.halaqabackend.common.exception.NotFoundException;
import com.halaqa.halaqabackend.common.exception.UnauthorizedException;
import com.halaqa.halaqabackend.file.dto.FileResponse;
import com.halaqa.halaqabackend.file.entity.File;
import com.halaqa.halaqabackend.file.entity.FileSource;
import com.halaqa.halaqabackend.file.event.FileAdded;
import com.halaqa.halaqabackend.file.event.FileRemoved;
import com.halaqa.halaqabackend.file.repository.FileRepository;
import com.halaqa.halaqabackend.group.GroupAccess;
import com.halaqa.halaqabackend.group.dto.IdResponse;
import com.halaqa.halaqabackend.group.entity.Group;
import com.halaqa.halaqabackend.group.entity.GroupMember;
import com.halaqa.halaqabackend.group.event.GroupEvents;
import com.halaqa.halaqabackend.storage.FileStorage;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.core.io.Resource;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.event.TransactionalEventListener;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.io.InputStream;
import java.io.UncheckedIOException;
import java.time.Clock;
import java.util.List;
import java.util.Locale;
import java.util.UUID;

import static com.halaqa.halaqabackend.group.GroupPermissions.Action.MANAGE_FILES;

@Service
public class FileService {

    // LIMITS.FILE_MAX_MB and LIMITS.FILES_PER_GROUP_MAX in the frontend.
    static final long MAX_BYTES = 25L * 1024 * 1024;
    static final int PANEL_MAX = 30;
    static final int NAME_MAX = 255;

    private final FileRepository files;
    private final GroupAccess access;
    private final FileStorage storage;
    private final FileUrls urls;
    private final ApplicationEventPublisher events;
    private final Clock clock;

    public FileService(FileRepository files, GroupAccess access, FileStorage storage, FileUrls urls,
                       ApplicationEventPublisher events, Clock clock) {
        this.files = files;
        this.access = access;
        this.storage = storage;
        this.urls = urls;
        this.events = events;
        this.clock = clock;
    }

    public record Download(Resource bytes, String name, String contentType, long sizeBytes) {
    }

    private record Checked(String name, String contentType, Integer width, Integer height) {
    }

    @Transactional(readOnly = true)
    public List<FileResponse> list(String userId, String groupId, String source) {
        FileSource wanted = source(source);
        access.member(groupId, userId);
        return files.findForGroup(groupId, wanted).stream().map(this::view).toList();
    }

    @Transactional
    public FileResponse upload(String userId, String groupId, MultipartFile upload, String source) {
        FileSource target = source(source);
        // The panel cap is a count rule, so two uploads racing for the 30th slot queue on the group row.
        Group group = target == FileSource.PANEL ? access.lockedGroup(groupId) : access.group(groupId);
        GroupMember me = access.member(groupId, userId);
        if (target == FileSource.PANEL) {
            access.require(me, MANAGE_FILES);
        }
        Checked checked = check(upload);
        if (target == FileSource.PANEL && files.countForGroup(groupId, FileSource.PANEL) >= PANEL_MAX) {
            throw new ConflictException("This group's Files panel is full — %d of %d".formatted(PANEL_MAX, PANEL_MAX), "file");
        }

        File file = new File();
        file.setGroup(group);
        file.setName(checked.name());
        file.setSizeBytes(upload.getSize());
        file.setContentType(checked.contentType());
        file.setWidth(checked.width());
        file.setHeight(checked.height());
        file.setUploadedBy(me.getUser());
        file.setSource(target);
        file.setStoragePath(folder(groupId) + UUID.randomUUID());
        files.saveAndFlush(file);
        write(file.getStoragePath(), upload);
        group.setLastActiveAt(clock.instant());

        if (target == FileSource.PANEL) {
            events.publishEvent(new FileAdded(groupId, file.getId(), userId));
        }
        return view(file);
    }

    @Transactional
    public IdResponse delete(String userId, String groupId, String fileId) {
        access.allowed(groupId, userId, MANAGE_FILES);
        File file = files.findInGroup(fileId, groupId).orElseThrow(FileService::fileNotFound);
        if (file.getSource() == FileSource.CHAT) {
            throw new BadRequestException("Files shared in the chat cannot be removed from here.", "id");
        }
        files.delete(file);
        events.publishEvent(new FileRemoved(groupId, file.getName(), userId));
        String path = file.getStoragePath();
        afterCommit(() -> storage.delete(path));
        return new IdResponse(fileId);
    }

    // A valid signature is checked before anything is read and needs no token; without one the caller
    // must be signed in and a member of the file's group.
    @Transactional(readOnly = true)
    public Download download(String userId, String fileId, String exp, String sig) {
        boolean signed = urls.valid(fileId, exp, sig);
        if (!signed && userId == null) {
            if (exp == null && sig == null) {
                throw new UnauthorizedException("Sign in to continue.");
            }
            throw new ForbiddenException("This link has expired. Open the file again from the group.");
        }
        File file = files.findById(fileId).orElseThrow(FileService::fileNotFound);
        if (!signed) {
            access.member(file.getGroup().getId(), userId);
        }
        if (!storage.exists(file.getStoragePath())) {
            throw fileNotFound();
        }
        return new Download(storage.read(file.getStoragePath()), file.getName(), file.getContentType(), file.getSizeBytes());
    }

    public FileResponse view(File file) {
        return FileResponse.from(file, urls.url(file.getId()));
    }

    // The rows went with the group (ON DELETE CASCADE); the bytes go once that is committed.
    @TransactionalEventListener
    void groupDeleted(GroupEvents.GroupDeleted event) {
        storage.deleteFolder(folder(event.groupId()));
    }

    private Checked check(MultipartFile upload) {
        if (upload == null || upload.isEmpty()) {
            throw new BadRequestException("Choose a file to upload.", "file");
        }
        if (upload.getSize() > MAX_BYTES) {
            throw new BadRequestException("File must be under 25 MB", "file");
        }
        String name = cleanName(upload.getOriginalFilename());
        if (name.isEmpty()) {
            throw new BadRequestException("The file needs a name.", "file");
        }
        if (name.length() > NAME_MAX) {
            throw new BadRequestException("File name must be at most %d characters.".formatted(NAME_MAX), "file");
        }
        String extension = FileTypes.extension(name);
        var document = FileTypes.documentType(extension);
        if (document.isPresent()) {
            return new Checked(name, document.get(), null, null);
        }
        if (FileTypes.looksLikeImage(extension, upload.getContentType())) {
            var image = FileTypes.readImage(bytes(upload)).orElseThrow(FileService::typeNotAllowed);
            return new Checked(name, image.contentType(), image.width(), image.height());
        }
        throw typeNotAllowed();
    }

    // Browsers send a bare name, but an old one may send "C:\fakepath\x.pdf"; control characters
    // would break the Content-Disposition header.
    static String cleanName(String original) {
        if (original == null) {
            return "";
        }
        String name = original.substring(Math.max(original.lastIndexOf('/'), original.lastIndexOf('\\')) + 1);
        return name.replaceAll("\\p{Cntrl}", "").strip();
    }

    private void write(String path, MultipartFile upload) {
        afterRollback(() -> storage.delete(path));
        try (InputStream in = upload.getInputStream()) {
            storage.write(path, in);
        } catch (IOException e) {
            throw new UncheckedIOException(e);
        }
    }

    private static byte[] bytes(MultipartFile upload) {
        try {
            return upload.getBytes();
        } catch (IOException e) {
            throw new UncheckedIOException(e);
        }
    }

    private static FileSource source(String source) {
        if (source == null || source.isBlank()) {
            return FileSource.PANEL;
        }
        try {
            return FileSource.valueOf(source.strip().toUpperCase(Locale.ROOT));
        } catch (IllegalArgumentException e) {
            throw new BadRequestException("Source must be PANEL or CHAT.", "source");
        }
    }

    private static String folder(String groupId) {
        return "files/" + groupId + "/";
    }

    private static void afterCommit(Runnable action) {
        TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
            @Override
            public void afterCommit() {
                action.run();
            }
        });
    }

    private static void afterRollback(Runnable action) {
        TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
            @Override
            public void afterCompletion(int status) {
                if (status != STATUS_COMMITTED) {
                    action.run();
                }
            }
        });
    }

    private static NotFoundException fileNotFound() {
        return new NotFoundException("File not found.", "id");
    }

    private static BadRequestException typeNotAllowed() {
        return new BadRequestException("That file type is not allowed", "file");
    }
}
