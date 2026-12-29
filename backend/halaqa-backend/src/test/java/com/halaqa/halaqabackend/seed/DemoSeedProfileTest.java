package com.halaqa.halaqabackend.seed;

import com.halaqa.halaqabackend.support.IntegrationTest;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.context.ApplicationContext;

import static org.assertj.core.api.Assertions.assertThat;

class DemoSeedProfileTest extends IntegrationTest {

    @Autowired
    private ApplicationContext context;

    @Test
    void withoutTheDevOrDemoProfileThereIsNoSeed() {
        assertThat(context.getBeanProvider(DemoSeed.class).getIfAvailable()).isNull();
        assertThat(jdbc.queryForObject("SELECT count(*) FROM users WHERE email = 'alex@halaqa.edu'", Integer.class))
                .isZero();
    }
}
