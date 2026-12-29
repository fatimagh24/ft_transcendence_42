package com.halaqa.halaqabackend.support;

import com.halaqa.halaqabackend.security.JwtService;
import com.halaqa.halaqabackend.user.entity.User;
import com.halaqa.halaqabackend.user.entity.UserSetting;
import com.halaqa.halaqabackend.user.repository.UserRepository;
import com.halaqa.halaqabackend.user.repository.UserSettingRepository;
import org.springframework.boot.test.context.TestComponent;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.transaction.support.TransactionTemplate;

import java.time.Instant;
import java.util.UUID;

@TestComponent
public class TestUsers {

    public static final String PASSWORD = "Abcdef1!";

    private final UserRepository users;
    private final UserSettingRepository settings;
    private final JwtService jwt;
    private final PasswordEncoder encoder;
    private final TransactionTemplate tx;

    public TestUsers(UserRepository users, UserSettingRepository settings, JwtService jwt, PasswordEncoder encoder,
                     TransactionTemplate tx) {
        this.users = users;
        this.settings = settings;
        this.jwt = jwt;
        this.encoder = encoder;
        this.tx = tx;
    }

    public User create(String name) {
        return tx.execute(status -> {
            User user = new User();
            user.setName(name);
            user.setEmail("u-" + UUID.randomUUID() + "@halaqa.test");
            user.setPasswordHash(encoder.encode(PASSWORD));
            users.saveAndFlush(user);
            UserSetting userSettings = new UserSetting();
            userSettings.setUser(user);
            settings.save(userSettings);
            return user;
        });
    }

    public User reload(User user) {
        return users.findById(user.getId()).orElseThrow();
    }

    public String bearer(User user) {
        return bearer(user, Instant.now());
    }

    public String bearer(User user, Instant authTime) {
        return "Bearer " + jwt.issue(reload(user), authTime);
    }
}
