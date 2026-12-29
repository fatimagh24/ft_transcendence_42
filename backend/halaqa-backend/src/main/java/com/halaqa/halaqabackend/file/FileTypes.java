package com.halaqa.halaqabackend.file;

import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.Set;

// The §9 allow-list, the same as FILE_EXTENSIONS / IMAGE_EXTENSIONS in the frontend's data/limits.js.
// The Content-Type we store and serve comes from here, never from the browser: a ".txt" that claims
// text/html must not come back as a page on our origin.
final class FileTypes {

    private static final String TEXT = "text/plain";

    private static final Map<String, String> DOCUMENTS = Map.ofEntries(
            Map.entry("pdf", "application/pdf"),
            Map.entry("doc", "application/msword"),
            Map.entry("docx", "application/vnd.openxmlformats-officedocument.wordprocessingml.document"),
            Map.entry("ppt", "application/vnd.ms-powerpoint"),
            Map.entry("pptx", "application/vnd.openxmlformats-officedocument.presentationml.presentation"),
            Map.entry("xls", "application/vnd.ms-excel"),
            Map.entry("xlsx", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"),
            Map.entry("csv", "text/csv"),
            Map.entry("txt", TEXT),
            Map.entry("md", "text/markdown"),
            Map.entry("rtf", "application/rtf"),
            Map.entry("zip", "application/zip"),
            Map.entry("py", TEXT),
            Map.entry("js", TEXT),
            Map.entry("ts", TEXT),
            Map.entry("java", TEXT),
            Map.entry("c", TEXT),
            Map.entry("cpp", TEXT),
            Map.entry("h", TEXT),
            Map.entry("json", "application/json"),
            Map.entry("ipynb", "application/x-ipynb+json"));

    private static final Set<String> IMAGE_EXTENSIONS = Set.of("png", "jpg", "jpeg", "webp", "gif");
    private static final Set<String> IMAGE_TYPES = Set.of("image/png", "image/jpeg", "image/webp", "image/gif");

    record Image(String contentType, int width, int height) {
    }

    private FileTypes() {
    }

    // Like the frontend's fileExtension: a leading dot (".env") is a name, not an extension.
    static String extension(String name) {
        int dot = name.lastIndexOf('.');
        return dot > 0 ? name.substring(dot + 1).toLowerCase(Locale.ROOT) : "";
    }

    static Optional<String> documentType(String extension) {
        return Optional.ofNullable(DOCUMENTS.get(extension));
    }

    // isAllowedImage: by extension, or by the claimed type when a phone picker sent a name without one.
    static boolean looksLikeImage(String extension, String claimedType) {
        return IMAGE_EXTENSIONS.contains(extension)
                || (claimedType != null && IMAGE_TYPES.contains(claimedType.toLowerCase(Locale.ROOT)));
    }

    // The header bytes decide what the image is and how big it is; anything unreadable is refused.
    static Optional<Image> readImage(byte[] b) {
        if (startsWith(b, 0, 0x89, 'P', 'N', 'G', 0x0D, 0x0A, 0x1A, 0x0A) && startsWith(b, 12, 'I', 'H', 'D', 'R')) {
            return image("image/png", int32(b, 16), int32(b, 20));
        }
        if (startsWith(b, 0, 'G', 'I', 'F', '8') && b.length >= 10) {
            return image("image/gif", u8(b, 6) | u8(b, 7) << 8, u8(b, 8) | u8(b, 9) << 8);
        }
        if (startsWith(b, 0, 'R', 'I', 'F', 'F') && startsWith(b, 8, 'W', 'E', 'B', 'P')) {
            return webp(b);
        }
        if (startsWith(b, 0, 0xFF, 0xD8, 0xFF)) {
            return jpeg(b);
        }
        return Optional.empty();
    }

    private static Optional<Image> webp(byte[] b) {
        if (startsWith(b, 12, 'V', 'P', '8', ' ') && b.length >= 30) {
            return image("image/webp", (u8(b, 26) | u8(b, 27) << 8) & 0x3FFF, (u8(b, 28) | u8(b, 29) << 8) & 0x3FFF);
        }
        if (startsWith(b, 12, 'V', 'P', '8', 'L') && b.length >= 25) {
            int b1 = u8(b, 22), b2 = u8(b, 23), b3 = u8(b, 24);
            return image("image/webp", 1 + ((b1 & 0x3F) << 8 | u8(b, 21)), 1 + ((b3 & 0x0F) << 10 | b2 << 2 | (b1 & 0xC0) >> 6));
        }
        if (startsWith(b, 12, 'V', 'P', '8', 'X') && b.length >= 30) {
            return image("image/webp", 1 + (u8(b, 24) | u8(b, 25) << 8 | u8(b, 26) << 16),
                    1 + (u8(b, 27) | u8(b, 28) << 8 | u8(b, 29) << 16));
        }
        return Optional.empty();
    }

    // Walks the segments up to the first start-of-frame, which carries the size.
    private static Optional<Image> jpeg(byte[] b) {
        int i = 2;
        while (i + 9 < b.length) {
            if (u8(b, i) != 0xFF) {
                return Optional.empty();
            }
            int marker = u8(b, i + 1);
            if (marker == 0xFF) {
                i++;
                continue;
            }
            boolean startOfFrame = marker >= 0xC0 && marker <= 0xCF && marker != 0xC4 && marker != 0xC8 && marker != 0xCC;
            if (startOfFrame) {
                return image("image/jpeg", u8(b, i + 7) << 8 | u8(b, i + 8), u8(b, i + 5) << 8 | u8(b, i + 6));
            }
            if (marker == 0xDA) {
                return Optional.empty();
            }
            i += 2 + (u8(b, i + 2) << 8 | u8(b, i + 3));
        }
        return Optional.empty();
    }

    private static Optional<Image> image(String contentType, int width, int height) {
        return width > 0 && height > 0 ? Optional.of(new Image(contentType, width, height)) : Optional.empty();
    }

    private static int u8(byte[] b, int i) {
        return b[i] & 0xFF;
    }

    private static int int32(byte[] b, int i) {
        return b.length < i + 4 ? 0 : u8(b, i) << 24 | u8(b, i + 1) << 16 | u8(b, i + 2) << 8 | u8(b, i + 3);
    }

    private static boolean startsWith(byte[] b, int offset, int... expected) {
        if (b.length < offset + expected.length) {
            return false;
        }
        for (int i = 0; i < expected.length; i++) {
            if (u8(b, offset + i) != expected[i]) {
                return false;
            }
        }
        return true;
    }
}
