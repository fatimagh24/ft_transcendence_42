package com.halaqa.halaqabackend.file;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.junit.jupiter.params.provider.ValueSource;

import javax.imageio.ImageIO;
import java.awt.image.BufferedImage;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.util.Arrays;

import static org.assertj.core.api.Assertions.assertThat;

class FileTypesTest {

    @ParameterizedTest
    @CsvSource({
            "notes.PDF, pdf",
            "archive.tar.zip, zip",
            ".env, ''",
            "README, ''",
            "trailing., ''"
    })
    void extensionFollowsTheFrontendRule(String name, String expected) {
        assertThat(FileTypes.extension(name)).isEqualTo(expected);
    }

    @Test
    void storedTypeComesFromTheExtensionNotTheBrowser() {
        assertThat(FileTypes.documentType("pdf")).contains("application/pdf");
        assertThat(FileTypes.documentType("js")).contains("text/plain");
        assertThat(FileTypes.documentType("ipynb")).contains("application/x-ipynb+json");
    }

    @ParameterizedTest
    @ValueSource(strings = {"html", "svg", "exe", "mp4", "mp3", "sh", ""})
    void everythingOffTheListIsRefused(String extension) {
        assertThat(FileTypes.documentType(extension)).isEmpty();
    }

    @Test
    void anImageIsRecognisedByExtensionOrByItsClaimedTypeWhenNamedWithoutOne() {
        assertThat(FileTypes.looksLikeImage("jpeg", null)).isTrue();
        assertThat(FileTypes.looksLikeImage("", "image/webp")).isTrue();
        assertThat(FileTypes.looksLikeImage("", "image/svg+xml")).isFalse();
        assertThat(FileTypes.looksLikeImage("", null)).isFalse();
    }

    @ParameterizedTest
    @CsvSource({"png, image/png", "jpg, image/jpeg", "gif, image/gif"})
    void realImagesGiveTheirTypeAndSize(String format, String type) throws IOException {
        var image = FileTypes.readImage(encode(format, 37, 21)).orElseThrow();
        assertThat(image).isEqualTo(new FileTypes.Image(type, 37, 21));
    }

    @Test
    void webpInAllThreeEncodings() {
        assertThat(FileTypes.readImage(webp("VP8 ", 0, 0, 0, 0x9D, 0x01, 0x2A, 0x40, 0x01, 0xC8, 0x00)))
                .contains(new FileTypes.Image("image/webp", 320, 200));
        assertThat(FileTypes.readImage(webp("VP8L", 0x2F, 0x63, 0x40, 0x0C, 0x00)))
                .contains(new FileTypes.Image("image/webp", 100, 50));
        assertThat(FileTypes.readImage(webp("VP8X", 0, 0, 0, 0, 0x7F, 0x02, 0x00, 0xDF, 0x01, 0x00)))
                .contains(new FileTypes.Image("image/webp", 640, 480));
    }

    @Test
    void bytesThatAreNotAnImageAreRefused() throws IOException {
        assertThat(FileTypes.readImage("<html><script>alert(1)</script>".getBytes(StandardCharsets.UTF_8))).isEmpty();
        assertThat(FileTypes.readImage(new byte[0])).isEmpty();
        byte[] png = encode("png", 4, 4);
        assertThat(FileTypes.readImage(Arrays.copyOf(png, 12))).isEmpty();
    }

    static byte[] encode(String format, int width, int height) throws IOException {
        BufferedImage image = new BufferedImage(width, height, BufferedImage.TYPE_INT_RGB);
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        ImageIO.write(image, format, out);
        return out.toByteArray();
    }

    private static byte[] webp(String chunk, int... afterChunkSize) {
        byte[] bytes = new byte[20 + afterChunkSize.length + 8];
        System.arraycopy("RIFF".getBytes(StandardCharsets.US_ASCII), 0, bytes, 0, 4);
        System.arraycopy("WEBP".getBytes(StandardCharsets.US_ASCII), 0, bytes, 8, 4);
        System.arraycopy(chunk.getBytes(StandardCharsets.US_ASCII), 0, bytes, 12, 4);
        for (int i = 0; i < afterChunkSize.length; i++) {
            bytes[20 + i] = (byte) afterChunkSize[i];
        }
        return bytes;
    }
}
