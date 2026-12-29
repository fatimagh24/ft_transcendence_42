package com.halaqa.halaqabackend.security;

import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;

import java.time.Clock;
import java.util.concurrent.atomic.AtomicLong;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

class AuthRateLimitTest {
    @Test
    void sharesTheQuotaAcrossAuthRoutesAndResetsEachMinute() throws Exception {
        AtomicLong time = new AtomicLong();
        Clock clock = mock(Clock.class);
        when(clock.millis()).thenAnswer(invocation -> time.get());
        AuthRateLimit filter = new AuthRateLimit(clock, 30);
        for (int i = 0; i < 30; i++) {
            assertThat(post(filter, "/login", "127.0.0.1").getStatus()).isEqualTo(400);
        }
        var blocked = post(filter, "/password/verify", "127.0.0.1");
        assertThat(blocked.getStatus()).isEqualTo(429);
        assertThat(blocked.getContentAsString()).contains("RATE_LIMITED");
        assertThat(post(filter, "/login", "127.0.0.2").getStatus()).isEqualTo(400);
        assertThat(post(filter, "/refresh", "127.0.0.1").getStatus()).isEqualTo(400);
        time.set(60_000);
        assertThat(post(filter, "/login", "127.0.0.1").getStatus()).isEqualTo(400);
    }

    private MockHttpServletResponse post(AuthRateLimit filter, String path, String ip) throws Exception {
        var request = new MockHttpServletRequest("POST", "/api/auth" + path);
        request.setRemoteAddr(ip);
        var response = new MockHttpServletResponse();
        filter.doFilter(request, response, (req, res) -> response.setStatus(400));
        return response;
    }
}
