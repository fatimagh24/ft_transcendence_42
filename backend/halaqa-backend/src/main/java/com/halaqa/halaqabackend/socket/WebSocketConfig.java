package com.halaqa.halaqabackend.socket;

import jakarta.annotation.PreDestroy;
import org.springframework.scheduling.concurrent.ThreadPoolTaskScheduler;
import com.halaqa.halaqabackend.config.HalaqaProperties;
import org.springframework.context.annotation.Configuration;
import org.springframework.messaging.simp.config.ChannelRegistration;
import org.springframework.messaging.simp.config.MessageBrokerRegistry;
import org.springframework.web.socket.config.annotation.EnableWebSocketMessageBroker;
import org.springframework.web.socket.config.annotation.StompEndpointRegistry;
import org.springframework.web.socket.config.annotation.WebSocketMessageBrokerConfigurer;

@Configuration
@EnableWebSocketMessageBroker
public class WebSocketConfig implements WebSocketMessageBrokerConfigurer {

    private final HalaqaProperties properties;
    private final ThreadPoolTaskScheduler heartbeats =
            new ThreadPoolTaskScheduler();
    private final StompGuard guard;
    private final Revocations revocations;

    public WebSocketConfig(HalaqaProperties properties, StompGuard guard, Revocations revocations) {
        this.properties = properties;
        this.guard = guard;
        this.revocations = revocations;
    }

    @Override
    public void registerStompEndpoints(StompEndpointRegistry registry) {
        registry.addEndpoint("/ws").setAllowedOrigins(properties.frontendUrl());
        registry.setErrorHandler(new SocketErrors());
    }

    @Override
    public void configureMessageBroker(MessageBrokerRegistry registry) {
        heartbeats.setThreadNamePrefix("ws-heartbeat-");
        heartbeats.initialize();
        registry.enableSimpleBroker("/topic", "/queue")
                .setTaskScheduler(heartbeats)
                .setHeartbeatValue(new long[]{10_000, 10_000});
        registry.setApplicationDestinationPrefixes("/app");
        registry.setUserDestinationPrefix("/user");
    }

    @PreDestroy
    void stopHeartbeats() {
        heartbeats.shutdown();
    }

    @Override
    public void configureClientInboundChannel(ChannelRegistration registration) {
        registration.interceptors(guard);
    }

    @Override
    public void configureClientOutboundChannel(ChannelRegistration registration) {
        registration.interceptors(revocations);
    }
}
