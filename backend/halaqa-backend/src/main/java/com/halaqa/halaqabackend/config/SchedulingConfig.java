package com.halaqa.halaqabackend.config;

import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.context.annotation.Configuration;
import org.springframework.scheduling.annotation.EnableScheduling;

// Off in tests (halaqa.scheduling=false), which call the jobs directly so timing never decides a result.
@Configuration
@EnableScheduling
@ConditionalOnProperty(name = "halaqa.scheduling", havingValue = "true", matchIfMissing = true)
public class SchedulingConfig {
}
