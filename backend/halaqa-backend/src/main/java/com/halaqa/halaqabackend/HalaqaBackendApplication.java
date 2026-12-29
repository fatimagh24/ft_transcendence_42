package com.halaqa.halaqabackend;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.boot.security.autoconfigure.UserDetailsServiceAutoConfiguration;

// Sign-in is JWT only; without this exclusion Boot creates an in-memory user and logs its password.
@SpringBootApplication(exclude = UserDetailsServiceAutoConfiguration.class)
public class HalaqaBackendApplication {

    public static void main(String[] args) {
        SpringApplication.run(HalaqaBackendApplication.class, args);
    }

}
