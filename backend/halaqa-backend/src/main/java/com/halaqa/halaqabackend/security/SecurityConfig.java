package com.halaqa.halaqabackend.security;

import org.springframework.beans.factory.annotation.Value;
import java.time.Clock;
import com.halaqa.halaqabackend.config.HalaqaProperties;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpMethod;
import org.springframework.security.config.Customizer;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configuration.EnableWebSecurity;
import org.springframework.security.config.annotation.web.configurers.AbstractHttpConfigurer;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.authentication.UsernamePasswordAuthenticationFilter;
import org.springframework.web.cors.CorsConfiguration;
import org.springframework.web.cors.CorsConfigurationSource;
import org.springframework.web.cors.UrlBasedCorsConfigurationSource;

import java.util.List;

@Configuration
@EnableWebSecurity
public class SecurityConfig {

    @Bean
    SecurityFilterChain api(HttpSecurity http, AccessTokens tokens, SecurityErrorHandler errors,
                            Clock clock,
                            @Value("${halaqa.auth-requests-per-minute:30}") int limit) throws Exception {
        return http
                // No session and no cookie-based auth on the API: the access token rides in a
                // header, which a cross-site form cannot set. The refresh cookie is SameSite=Lax.
                .csrf(AbstractHttpConfigurer::disable)
                .cors(Customizer.withDefaults())
                .sessionManagement(s -> s.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
                .httpBasic(AbstractHttpConfigurer::disable)
                .formLogin(AbstractHttpConfigurer::disable)
                .logout(AbstractHttpConfigurer::disable)
                .exceptionHandling(e -> e.authenticationEntryPoint(errors).accessDeniedHandler(errors))
                .authorizeHttpRequests(auth -> auth
                        .requestMatchers(HttpMethod.OPTIONS, "/**").permitAll()
                        .requestMatchers("/api/auth/**", "/error").permitAll()
                        // the link in the confirmation email is opened in a browser, without a token
                        .requestMatchers(HttpMethod.GET, "/api/me/email/confirm").permitAll()
                        // <img src> cannot send a bearer token; avatar names are random UUIDs
                        .requestMatchers(HttpMethod.GET, "/api/avatars/*").permitAll()
                        // a signed, short-lived URL or a bearer token; FileService decides which (§9)
                        .requestMatchers(HttpMethod.GET, "/api/files/*").permitAll()
                        // the socket signs in with the STOMP CONNECT frame, not the HTTP upgrade (§8.3)
                        .requestMatchers("/ws").permitAll()
                        // the container healthcheck; Caddy only proxies /api and /ws, so it is not public
                        .requestMatchers(HttpMethod.GET, "/actuator/health").permitAll()
                        .anyRequest().authenticated())
                .addFilterBefore(new JwtAuthenticationFilter(tokens), UsernamePasswordAuthenticationFilter.class)
                .addFilterBefore(new AuthRateLimit(clock, limit), JwtAuthenticationFilter.class)
                .build();
    }

    @Bean
    CorsConfigurationSource corsConfigurationSource(HalaqaProperties properties) {
        CorsConfiguration cors = new CorsConfiguration();
        cors.setAllowedOrigins(List.of(properties.frontendUrl()));
        cors.setAllowedMethods(List.of("GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"));
        cors.setAllowedHeaders(List.of("Authorization", "Content-Type"));
        cors.setAllowCredentials(true);
        cors.setMaxAge(3600L);
        UrlBasedCorsConfigurationSource source = new UrlBasedCorsConfigurationSource();
        source.registerCorsConfiguration("/**", cors);
        return source;
    }

    @Bean
    PasswordEncoder passwordEncoder() {
        return new BCryptPasswordEncoder();
    }
}
