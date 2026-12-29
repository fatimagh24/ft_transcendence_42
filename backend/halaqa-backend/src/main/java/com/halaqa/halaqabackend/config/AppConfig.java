package com.halaqa.halaqabackend.config;

import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

import java.time.Clock;

@Configuration
@EnableConfigurationProperties({HalaqaProperties.class, GoogleProperties.class})
public class AppConfig {

    // Services read the time from here, so tests can freeze it.
    @Bean
    Clock clock() {
        return Clock.systemUTC();
    }
}
