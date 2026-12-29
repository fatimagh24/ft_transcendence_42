package com.halaqa.halaqabackend.socket;

import com.halaqa.halaqabackend.group.GroupTestBase;
import com.halaqa.halaqabackend.support.StompTestClient;
import com.halaqa.halaqabackend.user.entity.User;
import org.junit.jupiter.api.Test;
import tools.jackson.databind.JsonNode;

import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.BlockingQueue;
import java.util.concurrent.TimeUnit;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

class ChatSocketIntegrationTest extends GroupTestBase {

    @Test
    void connectNeedsAValidToken() throws Exception {
        try (StompTestClient none = StompTestClient.connect(port, null);
             StompTestClient bad = StompTestClient.connect(port, "Bearer not-a-token")) {
            assertThat(none.errors.poll(5, TimeUnit.SECONDS)).isEqualTo("Sign in to continue.");
            assertThat(bad.errors.poll(5, TimeUnit.SECONDS)).isEqualTo("Sign in to continue.");
        }
    }

    @Test
    void aMessageReachesEveryMemberOnTheTopic() throws Exception {
        User alex = users.create("Alex Chen");
        User sara = users.create("Sara Haddad");
        String id = createGroup(alex, "Live", OPEN, 10);
        join(sara, id);

        try (StompTestClient alexes = StompTestClient.connect(port, users.bearer(alex));
             StompTestClient saras = StompTestClient.connect(port, users.bearer(sara))) {
            BlockingQueue<JsonNode> alexSees = alexes.subscribe("/topic/groups/" + id + "/messages");
            BlockingQueue<JsonNode> saraSees = saras.subscribe("/topic/groups/" + id + "/messages");

            saras.send("/app/groups/" + id + "/messages", send("c-live", "text", "hello", List.of(alex.getId()), null));

            JsonNode got = alexSees.poll(5, TimeUnit.SECONDS);
            assertThat(got).isNotNull();
            assertThat(got.get("clientId").asString()).isEqualTo("c-live");
            assertThat(got.get("author").get("id").asString()).isEqualTo(sara.getId());
            assertThat(got.get("author").get("kind").asString()).isEqualTo("USER");
            assertThat(got.get("type").asString()).isEqualTo("text");
            assertThat(got.get("time").asString()).endsWith("Z");
            assertThat(got.get("mentions").get(0).asString()).isEqualTo(alex.getId());
            JsonNode echo = saraSees.poll(5, TimeUnit.SECONDS);
            assertThat(echo).isNotNull();
            assertThat(echo.get("id").asString()).isEqualTo(got.get("id").asString());
        }
    }

    @Test
    void aRefusedSendComesBackOnlyToTheSenderWithItsClientId() throws Exception {
        User alex = users.create("Alex Chen");
        User sara = users.create("Sara Haddad");
        String id = createGroup(alex, "Refused", OPEN, 10);
        join(sara, id);

        try (StompTestClient saras = StompTestClient.connect(port, users.bearer(sara));
             StompTestClient alexes = StompTestClient.connect(port, users.bearer(alex))) {
            BlockingQueue<JsonNode> saraErrors = saras.subscribe("/user/queue/errors");
            BlockingQueue<JsonNode> alexErrors = alexes.subscribe("/user/queue/errors");
            BlockingQueue<JsonNode> topic = alexes.subscribe("/topic/groups/" + id + "/messages");

            saras.send("/app/groups/" + id + "/messages", send("c-sys", "system", "Sara is now the owner", null, null));
            JsonNode error = saraErrors.poll(5, TimeUnit.SECONDS);
            assertThat(error).isNotNull();
            assertThat(error.get("status").asInt()).isEqualTo(400);
            assertThat(error.get("field").asString()).isEqualTo("type");
            assertThat(error.get("clientId").asString()).isEqualTo("c-sys");

            saras.send("/app/groups/" + id + "/messages", send("c-all", "text", "@everyone", List.of("everyone"), null));
            JsonNode forbidden = saraErrors.poll(5, TimeUnit.SECONDS);
            assertThat(forbidden.get("status").asInt()).isEqualTo(403);
            assertThat(forbidden.get("field").asString()).isEqualTo("mentions");

            assertThat(topic.poll(500, TimeUnit.MILLISECONDS)).isNull();
            assertThat(alexErrors.poll(200, TimeUnit.MILLISECONDS)).isNull();
        }
    }

    @Test
    void subscribingOutsideYourGroupsIsRejected() throws Exception {
        User alex = users.create("Alex Chen");
        User omar = users.create("Omar Farooq");
        String id = createGroup(alex, "Private topic", REQUEST, 10);

        for (String topic : List.of("messages", "tasks", "presence")) {
            try (StompTestClient omars = StompTestClient.connect(port, users.bearer(omar))) {
                omars.subscribe("/topic/groups/" + id + "/" + topic);
                assertThat(omars.errors.poll(5, TimeUnit.SECONDS)).isEqualTo("Only members of this group can do that.");
            }
        }
        try (StompTestClient omars = StompTestClient.connect(port, users.bearer(omar))) {
            omars.subscribe("/topic/anything");
            assertThat(omars.errors.poll(5, TimeUnit.SECONDS)).isEqualTo("Unknown destination.");
        }
    }

    @Test
    void nobodySendsStraightOntoATopic() throws Exception {
        User alex = users.create("Alex Chen");
        String id = createGroup(alex, "Forgery", OPEN, 10);

        try (StompTestClient alexes = StompTestClient.connect(port, users.bearer(alex))) {
            alexes.send("/topic/groups/" + id + "/messages", send("c-x", "system", "forged", null, null));
            assertThat(alexes.errors.poll(5, TimeUnit.SECONDS)).isEqualTo("You can only send to /app/groups/{id}/messages.");
        }
        assertThat(jdbc.queryForObject("select count(*) from messages where group_id = ? and content = 'forged'",
                Long.class, id)).isZero();
    }

    @Test
    void someoneRemovedStopsReceivingTheGroup() throws Exception {
        User alex = users.create("Alex Chen");
        User sara = users.create("Sara Haddad");
        String id = createGroup(alex, "Kicked", OPEN, 10);
        join(sara, id);

        try (StompTestClient saras = StompTestClient.connect(port, users.bearer(sara));
             StompTestClient alexes = StompTestClient.connect(port, users.bearer(alex))) {
            BlockingQueue<JsonNode> saraSees = saras.subscribe("/topic/groups/" + id + "/messages");
            BlockingQueue<JsonNode> alexSees = alexes.subscribe("/topic/groups/" + id + "/messages");

            call(alex, "DELETE", "/api/groups/" + id + "/members/" + sara.getId()).andExpect(status().isOk());
            assertThat(alexSees.poll(5, TimeUnit.SECONDS).get("content").asString())
                    .isEqualTo("Sara Haddad was removed from the group");

            alexes.send("/app/groups/" + id + "/messages", send("c-after", "text", "after the kick", null, null));
            assertThat(alexSees.poll(5, TimeUnit.SECONDS).get("content").asString()).isEqualTo("after the kick");
            assertThat(saraSees.poll(500, TimeUnit.MILLISECONDS)).isNull();

            join(sara, id);
            assertThat(saraSees.poll(5, TimeUnit.SECONDS).get("content").asString()).isEqualTo("Sara Haddad joined the group");
        }
    }

    @Test
    void presenceIsAnnouncedToTheUsersGroups() throws Exception {
        User alex = users.create("Alex Chen");
        User sara = users.create("Sara Haddad");
        String id = createGroup(alex, "Presence", OPEN, 10);
        join(sara, id);

        try (StompTestClient alexes = StompTestClient.connect(port, users.bearer(alex))) {
            BlockingQueue<JsonNode> presence = alexes.subscribe("/topic/groups/" + id + "/presence");
            presence.clear();

            StompTestClient saras = StompTestClient.connect(port, users.bearer(sara));
            saras.session();
            assertThat(nextFor(presence, sara)).isEqualTo("ONLINE");

            mvcPatchSettings(sara, "{\"presence\":\"DND\"}");
            assertThat(nextFor(presence, sara)).isEqualTo("DND");

            mvcPatchSettings(sara, "{\"presence\":\"INVISIBLE\"}");
            assertThat(nextFor(presence, sara)).isEqualTo("OFFLINE");

            mvcPatchSettings(sara, "{\"presence\":\"ONLINE\"}");
            assertThat(nextFor(presence, sara)).isEqualTo("ONLINE");

            saras.close();
            assertThat(nextFor(presence, sara)).isEqualTo("OFFLINE");
        }
    }

    private void mvcPatchSettings(User who, String body) throws Exception {
        call(who, "PATCH", "/api/me/settings", body).andExpect(status().isOk());
    }

    private static String nextFor(BlockingQueue<JsonNode> frames, User user) throws InterruptedException {
        long deadline = System.nanoTime() + TimeUnit.SECONDS.toNanos(5);
        while (System.nanoTime() < deadline) {
            JsonNode frame = frames.poll(200, TimeUnit.MILLISECONDS);
            if (frame != null && frame.get("userId").asString().equals(user.getId())) {
                return frame.get("presence").asString();
            }
        }
        return null;
    }

    private static Map<String, Object> send(String clientId, String type, String content, List<String> mentions,
                                            String replyToId) {
        Map<String, Object> body = new HashMap<>();
        body.put("clientId", clientId);
        body.put("type", type);
        body.put("content", content);
        body.put("mentions", mentions);
        body.put("replyToId", replyToId);
        return body;
    }
}
