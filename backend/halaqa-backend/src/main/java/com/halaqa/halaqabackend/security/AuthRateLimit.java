package com.halaqa.halaqabackend.security;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;
import java.time.Clock;
import java.util.HashMap;
import java.util.Map;
import java.util.Set;

final class AuthRateLimit extends OncePerRequestFilter {
    private static final Set<String> PATHS = Set.of("/api/auth/login", "/api/auth/login/2fa",
            "/api/auth/register", "/api/auth/verify", "/api/auth/verify/send", "/api/auth/password/forgot",
            "/api/auth/password/verify", "/api/auth/password/reset");

    private final Clock clock;
    private final int limit;
    private final Map<String, Integer> attempts = new HashMap<>();
    private long minute = Long.MIN_VALUE;

    AuthRateLimit(Clock clock, int limit) {
        this.clock = clock;
        this.limit = limit;
    }

    @Override
    protected boolean shouldNotFilter(HttpServletRequest request) {
        String path = request.getRequestURI().substring(request.getContextPath().length());
        return !"POST".equals(request.getMethod()) || !PATHS.contains(path);
    }

    private synchronized boolean allow(String address) {
        long now = Math.floorDiv(clock.millis(), 60_000);
        if (now != minute) {
            attempts.clear();
            minute = now;
        }
        int count = attempts.getOrDefault(address, 0);
        if (count >= limit) {
            return false;
        }
        attempts.put(address, count + 1);
        return true;
    }

    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain)
            throws IOException, ServletException {
        if (allow(request.getRemoteAddr())) {
            chain.doFilter(request, response);
            return;
        }
        response.setStatus(429);
        response.setContentType("application/json");
        response.getWriter().write("""
                {"message":"Too many requests. Wait a minute before trying again.","field":null,"code":"RATE_LIMITED"}""");
    }
}
