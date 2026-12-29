package com.halaqa.halaqabackend.notification;

import com.halaqa.halaqabackend.support.StompTestClient;
import com.halaqa.halaqabackend.user.entity.User;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import tools.jackson.databind.JsonNode;

import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.BlockingQueue;
import java.util.concurrent.TimeUnit;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

class ChatNotificationsIntegrationTest extends NotificationTestBase {

    private User lina;
    private User sara;
    private User omar;
    private String groupId;
    private StompTestClient saras;
    private BlockingQueue<JsonNode> topic;

    @BeforeEach
    void group() throws Exception {
        lina = users.create("Lina Saleh");
        sara = users.create("Sara Haddad");
        omar = users.create("Omar Farooq");
        groupId = createGroup(lina, "Graphs", OPEN, 10);
        join(sara, groupId);
        join(omar, groupId);
        jdbc.update("update user_settings set messages_mode = 'all' where user_id = ?", lina.getId());
        saras = StompTestClient.connect(port, users.bearer(sara));
        topic = saras.subscribe("/topic/groups/" + groupId + "/messages");
    }

    @AfterEach
    void close() {
        saras.close();
    }

    @Test
    void plainMessagesBumpOneRowForModeAllOnly() throws Exception {
        String first = say(saras, "c-1", "hello", null, null);
        say(saras, "c-2", "anyone here?", null, null);

        assertThat(typed(lina, "MESSAGES")).containsExactly("2 unread messages in Graphs");
        assertThat(jdbc.queryForObject("select count from notifications where user_id = ? and type = 'MESSAGES'",
                Integer.class, lina.getId())).isEqualTo(2);
        assertThat(chat(omar)).isEmpty();
        assertThat(chat(sara)).isEmpty();
        assertThat(first).isNotNull();
    }

    @Test
    void aMentionReplacesTheMessagesRowForThatPersonOnly() throws Exception {
        jdbc.update("update user_settings set messages_mode = 'all' where user_id = ?", omar.getId());
        say(saras, "c-1", "@Omar can you check this?", List.of(omar.getId()), null);

        assertThat(typed(omar, "MENTION")).containsExactly("Sara Haddad mentioned you");
        assertThat(typed(omar, "MESSAGES")).isEmpty();
        assertThat(typed(lina, "MESSAGES")).containsExactly("1 unread message in Graphs");
        assertThat(typed(lina, "MENTION")).isEmpty();
        assertThat(target(omar, "Sara Haddad mentioned you")).isEqualTo("WORKSPACE:" + groupId);
    }

    @Test
    void aReplyIsAMentionOfTheAuthor() throws Exception {
        try (StompTestClient linas = StompTestClient.connect(port, users.bearer(lina))) {
            String original = say(linas, "c-l", "who did problem 3?", null, null);
            say(saras, "c-r", "me!", null, original);
        }

        assertThat(typed(lina, "MENTION")).containsExactly("Sara Haddad replied to you");
        assertThat(typed(lina, "MESSAGES")).isEmpty();
    }

    @Test
    void everyoneFromTheOwnerMentionsEveryMember() throws Exception {
        try (StompTestClient linas = StompTestClient.connect(port, users.bearer(lina))) {
            say(linas, "c-e", "@everyone meeting at 5", List.of("everyone"), null);
        }

        assertThat(typed(sara, "MENTION")).containsExactly("Lina Saleh mentioned you");
        assertThat(typed(omar, "MENTION")).containsExactly("Lina Saleh mentioned you");
        assertThat(chat(lina)).isEmpty();
    }

    @Test
    void aRetriedClientIdAndSystemLinesNotifyNobody() throws Exception {
        say(saras, "c-1", "hello", null, null);
        say(saras, "c-1", "hello", null, null);
        call(omar, "POST", "/api/groups/" + groupId + "/leave").andExpect(status().isOk());
        assertThat(topic.poll(5, TimeUnit.SECONDS)).isNotNull();

        assertThat(typed(lina, "MESSAGES")).containsExactly("1 unread message in Graphs");
    }

    @Test
    void openingTheWorkspaceClearsTheMessagesRow() throws Exception {
        say(saras, "c-1", "hello", null, null);
        call(lina, "GET", "/api/groups/" + groupId + "/messages").andExpect(status().isOk());

        assertThat(typed(lina, "MESSAGES")).isEmpty();
    }

    private List<String> chat(User user) {
        return jdbc.queryForList("select title from notifications where user_id = ? and type in ('MESSAGES', 'MENTION')",
                String.class, user.getId());
    }

    // Waits for the broadcast, then for the notification work that runs after the same commit.
    private String say(StompTestClient client, String clientId, String content, List<String> mentions,
                       String replyToId) throws Exception {
        Map<String, Object> body = new HashMap<>();
        body.put("clientId", clientId);
        body.put("type", "text");
        body.put("content", content);
        body.put("mentions", mentions);
        body.put("replyToId", replyToId);
        client.send("/app/groups/" + groupId + "/messages", body);
        JsonNode frame = topic.poll(5, TimeUnit.SECONDS);
        assertThat(frame).isNotNull();
        Thread.sleep(300);
        return frame.get("id").asString();
    }
}
