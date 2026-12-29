package com.halaqa.halaqabackend.socket;

import com.halaqa.halaqabackend.config.HalaqaProperties;
import com.halaqa.halaqabackend.group.GroupTestBase;
import com.halaqa.halaqabackend.security.JwtService;
import com.halaqa.halaqabackend.support.StompTestClient;
import com.halaqa.halaqabackend.support.TestUsers;
import com.halaqa.halaqabackend.user.entity.User;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import tools.jackson.databind.JsonNode;

import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.Map;
import java.util.concurrent.BlockingQueue;
import java.util.concurrent.TimeUnit;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

class SocketSessionLifetimeIntegrationTest extends GroupTestBase {

    @Autowired
    private HalaqaProperties properties;

    @Test
    void aPasswordChangeClosesEveryOpenSocketOfThatUserOnly() throws Exception {
        User alex = users.create("Alex Chen");
        User sara = users.create("Sara Haddad");
        String id = createGroup(alex, "Revoked", OPEN, 10);
        join(sara, id);
        String newPassword = "Newpass1!";

        try (StompTestClient saraTab1 = StompTestClient.connect(port, users.bearer(sara));
             StompTestClient saraTab2 = StompTestClient.connect(port, users.bearer(sara));
             StompTestClient alexes = StompTestClient.connect(port, users.bearer(alex))) {
            saraTab1.subscribe("/topic/groups/" + id + "/messages");
            saraTab2.subscribe("/topic/groups/" + id + "/messages");
            BlockingQueue<JsonNode> alexSees = alexes.subscribe("/topic/groups/" + id + "/messages");

            call(sara, "POST", "/api/me/password", """
                    {"currentPassword":"%s","newPassword":"%s","confirmPassword":"%s"}"""
                    .formatted(TestUsers.PASSWORD, newPassword, newPassword)).andExpect(status().isNoContent());

            assertThat(saraTab1.errors.poll(5, TimeUnit.SECONDS)).isEqualTo("Your session has ended. Sign in again.");
            assertThat(saraTab2.errors.poll(5, TimeUnit.SECONDS)).isEqualTo("Your session has ended. Sign in again.");
            assertThat(waitUntilClosed(saraTab1)).isTrue();
            assertThat(waitUntilClosed(saraTab2)).isTrue();

            alexes.send("/app/groups/" + id + "/messages", text("c-still", "still here"));
            assertThat(alexSees.poll(5, TimeUnit.SECONDS).get("content").asString()).isEqualTo("still here");
            assertThat(alexes.errors).isEmpty();
        }
    }

    @Test
    void aFrameAfterTheTokenExpiredIsRefusedAndTheSocketCloses() throws Exception {
        User alex = users.create("Alex Chen");
        String id = createGroup(alex, "Expiring", OPEN, 10);
        String shortLived = "Bearer " + tokenExpiringIn(alex, 2);

        try (StompTestClient alexes = StompTestClient.connect(port, shortLived)) {
            BlockingQueue<JsonNode> topic = alexes.subscribe("/topic/groups/" + id + "/messages");
            alexes.send("/app/groups/" + id + "/messages", text("c-before", "before expiry"));
            assertThat(topic.poll(5, TimeUnit.SECONDS).get("content").asString()).isEqualTo("before expiry");

            Thread.sleep(2500);
            alexes.send("/app/groups/" + id + "/messages", text("c-after", "after expiry"));

            assertThat(alexes.errors.poll(5, TimeUnit.SECONDS)).isEqualTo("Your session has expired. Sign in again.");
            assertThat(waitUntilClosed(alexes)).isTrue();
        }
        assertThat(jdbc.queryForObject("select count(*) from messages where group_id = ? and client_id = 'c-after'",
                Long.class, id)).isZero();
    }

    @Test
    void aValidSessionKeepsWorkingAcrossFrames() throws Exception {
        User alex = users.create("Alex Chen");
        String id = createGroup(alex, "Steady", OPEN, 10);

        try (StompTestClient alexes = StompTestClient.connect(port, users.bearer(alex))) {
            BlockingQueue<JsonNode> topic = alexes.subscribe("/topic/groups/" + id + "/messages");
            for (int i = 0; i < 3; i++) {
                alexes.send("/app/groups/" + id + "/messages", text("c-" + i, "message " + i));
                assertThat(topic.poll(5, TimeUnit.SECONDS).get("content").asString()).isEqualTo("message " + i);
            }
            alexes.subscribe("/topic/groups/" + id + "/tasks");
            assertThat(alexes.session().isConnected()).isTrue();
            assertThat(alexes.errors).isEmpty();
        }
    }

    // A token signed as if issued just under an hour ago, so it has `seconds` left.
    private String tokenExpiringIn(User user, int seconds) {
        Instant issued = Instant.now().minusSeconds(properties.jwt().accessTtlSeconds() - seconds);
        return new JwtService(properties, Clock.fixed(issued, ZoneOffset.UTC)).issue(users.reload(user), issued);
    }

    private static boolean waitUntilClosed(StompTestClient client) throws Exception {
        long deadline = System.nanoTime() + TimeUnit.SECONDS.toNanos(5);
        while (System.nanoTime() < deadline) {
            if (!client.session().isConnected()) {
                return true;
            }
            Thread.sleep(50);
        }
        return false;
    }

    private static Map<String, Object> text(String clientId, String content) {
        return Map.of("clientId", clientId, "type", "text", "content", content);
    }
}
