package com.halaqa.halaqabackend.file;

import com.halaqa.halaqabackend.config.HalaqaProperties;
import org.junit.jupiter.api.Test;
import org.springframework.web.util.UriComponentsBuilder;

import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;

import static org.assertj.core.api.Assertions.assertThat;

class FileUrlsTest {

    private static final Instant NOW = Instant.parse("2026-10-31T12:00:00Z");
    private static final HalaqaProperties PROPERTIES = new HalaqaProperties(null, null, null, null,
            new HalaqaProperties.Jwt("test-secret-that-is-long-enough-for-hs256-signing", 3600));

    private final FileUrls urls = at(NOW);

    @Test
    void aFreshUrlIsValidForFifteenMinutes() {
        var url = parts(urls.url("f-12"));
        assertThat(url.path()).isEqualTo("/api/files/f-12");
        assertThat(url.exp()).isEqualTo(String.valueOf(NOW.plusSeconds(900).getEpochSecond()));

        assertThat(urls.valid("f-12", url.exp(), url.sig())).isTrue();
        assertThat(at(NOW.plusSeconds(900)).valid("f-12", url.exp(), url.sig())).isTrue();
        assertThat(at(NOW.plusSeconds(901)).valid("f-12", url.exp(), url.sig())).isFalse();
    }

    @Test
    void anyChangeBreaksTheSignature() {
        var url = parts(urls.url("f-12"));
        String later = String.valueOf(Long.parseLong(url.exp()) + 3600);
        String flipped = (url.sig().charAt(0) == 'A' ? 'B' : 'A') + url.sig().substring(1);

        assertThat(urls.valid("f-13", url.exp(), url.sig())).isFalse();
        assertThat(urls.valid("f-12", later, url.sig())).isFalse();
        assertThat(urls.valid("f-12", url.exp(), flipped)).isFalse();
        assertThat(urls.valid("f-12", "soon", url.sig())).isFalse();
        assertThat(urls.valid("f-12", null, url.sig())).isFalse();
        assertThat(urls.valid("f-12", url.exp(), null)).isFalse();
    }

    @Test
    void theSignatureIsUrlSafeAndNeverTheJwtKeyItself() {
        String sig = parts(urls.url("f-12")).sig();
        assertThat(sig).matches("[A-Za-z0-9_-]{43}");
        HalaqaProperties other = new HalaqaProperties(null, null, null, null,
                new HalaqaProperties.Jwt("another-secret-that-is-long-enough-for-hs256", 3600));
        assertThat(new FileUrls(other, Clock.fixed(NOW, ZoneOffset.UTC)).valid("f-12", parts(urls.url("f-12")).exp(), sig))
                .isFalse();
    }

    private static FileUrls at(Instant now) {
        return new FileUrls(PROPERTIES, Clock.fixed(now, ZoneOffset.UTC));
    }

    private record Parts(String path, String exp, String sig) {
    }

    private static Parts parts(String url) {
        var uri = UriComponentsBuilder.fromUriString(url).build();
        return new Parts(uri.getPath(), uri.getQueryParams().getFirst("exp"), uri.getQueryParams().getFirst("sig"));
    }
}
