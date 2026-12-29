package com.halaqa.halaqabackend.notification;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;

// The change that caused a notification has already committed; a failure here must not
// turn that request into an error.
@Component
class SafeRun {

    private static final Logger log = LoggerFactory.getLogger(SafeRun.class);

    void run(String what, Runnable work) {
        try {
            work.run();
        } catch (RuntimeException e) {
            log.error("Could not deliver {} notifications", what, e);
        }
    }
}
