package com.halaqa.halaqabackend.user;

import com.halaqa.halaqabackend.common.exception.BadRequestException;
import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class AvatarServiceTest {

    @Test
    void recognisesPngJpegAndWebpByTheirBytes() {
        assertThat(AvatarService.extensionOf(new byte[]{(byte) 0x89, 'P', 'N', 'G', 0x0D, 0x0A, 0x1A, 0x0A, 0})).isEqualTo("png");
        assertThat(AvatarService.extensionOf(new byte[]{(byte) 0xFF, (byte) 0xD8, (byte) 0xFF, 0})).isEqualTo("jpg");
        assertThat(AvatarService.extensionOf("RIFF\0\0\0\0WEBPVP8 ".getBytes())).isEqualTo("webp");
    }

    @Test
    void refusesAnythingElse() {
        assertThatThrownBy(() -> AvatarService.extensionOf("GIF89a".getBytes()))
                .isInstanceOf(BadRequestException.class)
                .hasFieldOrPropertyWithValue("field", "file");
        assertThatThrownBy(() -> AvatarService.extensionOf(new byte[0])).isInstanceOf(BadRequestException.class);
    }
}
