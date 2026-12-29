package com.halaqa.halaqabackend.support;

import com.halaqa.halaqabackend.common.ImageFormats;
import com.halaqa.halaqabackend.common.exception.BadRequestException;
import com.halaqa.halaqabackend.common.exception.NotFoundException;
import com.halaqa.halaqabackend.storage.FileStorage;
import com.halaqa.halaqabackend.support.dto.SupportResponse;
import com.halaqa.halaqabackend.support.entity.SupportAttachment;
import com.halaqa.halaqabackend.support.entity.SupportRequest;
import com.halaqa.halaqabackend.support.repository.SupportRequestRepository;
import com.halaqa.halaqabackend.user.entity.User;
import com.halaqa.halaqabackend.user.repository.UserRepository;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;

import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.io.UncheckedIOException;
import java.security.SecureRandom;
import java.util.List;
import java.util.Set;
import java.util.UUID;

// POST /api/support (§10.4): stored, then mailed to the team once it has committed.
@Service
public class SupportService {

    static final Set<String> CATEGORIES = Set.of("Bug", "Account", "Something else");
    static final int MESSAGE_MAX = 500;
    static final int FILES_MAX = 5;
    static final long FILE_MAX_BYTES = 5L * 1024 * 1024;
    private static final String TICKET_ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";
    private static final SecureRandom RANDOM = new SecureRandom();

    private final SupportRequestRepository requests;
    private final UserRepository users;
    private final FileStorage storage;
    private final ApplicationEventPublisher events;

    public SupportService(SupportRequestRepository requests, UserRepository users, FileStorage storage,
                          ApplicationEventPublisher events) {
        this.requests = requests;
        this.users = users;
        this.storage = storage;
        this.events = events;
    }

    public record Submitted(String requestId) {
    }

    @Transactional
    public SupportResponse submit(String userId, String category, String message, List<MultipartFile> files) {
        User user = users.findById(userId).filter(u -> !u.isDeleted())
                .orElseThrow(() -> new NotFoundException("User not found."));
        if (category == null || !CATEGORIES.contains(category)) {
            throw new BadRequestException("Pick a category.", "category");
        }
        String text = message == null ? "" : message.strip();
        if (text.isEmpty()) {
            throw new BadRequestException("Please enter a description of the problem.", "message");
        }
        if (text.length() > MESSAGE_MAX) {
            throw new BadRequestException("Keep the description under " + MESSAGE_MAX + " characters.", "message");
        }
        List<MultipartFile> screenshots = files == null ? List.of() : files.stream().filter(f -> !f.isEmpty()).toList();
        if (screenshots.size() > FILES_MAX) {
            throw new BadRequestException("Attach at most " + FILES_MAX + " screenshots.", "attachments");
        }
        List<byte[]> contents = screenshots.stream().map(SupportService::checked).toList();

        SupportRequest request = new SupportRequest();
        request.setUser(user);
        request.setTicketCode(newTicketCode());
        request.setCategory(category);
        request.setMessage(text);
        requests.saveAndFlush(request);
        for (int i = 0; i < screenshots.size(); i++) {
            String extension = ImageFormats.extensionOf(contents.get(i)).orElseThrow();
            String path = "support/" + request.getId() + "/" + UUID.randomUUID() + "." + extension;
            storage.write(path, new ByteArrayInputStream(contents.get(i)));
            SupportAttachment attachment = new SupportAttachment();
            attachment.setRequest(request);
            attachment.setName(displayName(screenshots.get(i).getOriginalFilename(), extension));
            attachment.setContentType(ImageFormats.contentType(extension));
            attachment.setSizeBytes(contents.get(i).length);
            attachment.setStoragePath(path);
            attachment.setPosition(i);
            request.getAttachments().add(attachment);
        }
        requests.flush();
        events.publishEvent(new Submitted(request.getId()));
        return new SupportResponse(request.getTicketCode(), category, text,
                request.getAttachments().stream().map(SupportAttachment::getName).toList(), request.getCreatedAt());
    }

    // 36^6 codes; a clash is rare enough that a few tries always find a free one.
    private String newTicketCode() {
        for (int attempt = 0; attempt < 10; attempt++) {
            StringBuilder code = new StringBuilder("HLQ-");
            for (int i = 0; i < 6; i++) {
                code.append(TICKET_ALPHABET.charAt(RANDOM.nextInt(TICKET_ALPHABET.length())));
            }
            if (!requests.existsByTicketCode(code.toString())) {
                return code.toString();
            }
        }
        throw new IllegalStateException("No free ticket code after 10 tries");
    }

    private static byte[] checked(MultipartFile file) {
        if (file.getSize() > FILE_MAX_BYTES) {
            throw new BadRequestException("Each screenshot must be under 5 MB.", "attachments");
        }
        byte[] bytes;
        try {
            bytes = file.getBytes();
        } catch (IOException e) {
            throw new UncheckedIOException(e);
        }
        if (ImageFormats.extensionOf(bytes).isEmpty()) {
            throw new BadRequestException("Screenshots must be PNG, JPG or WebP images.", "attachments");
        }
        return bytes;
    }

    private static String displayName(String original, String extension) {
        String name = original == null ? "" : original.replaceAll("[\\\\/\\r\\n]", "_").strip();
        if (name.isEmpty()) {
            name = "screenshot." + extension;
        }
        return name.length() > 255 ? name.substring(name.length() - 255) : name;
    }
}
