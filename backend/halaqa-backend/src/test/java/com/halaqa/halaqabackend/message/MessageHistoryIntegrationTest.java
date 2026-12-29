package com.halaqa.halaqabackend.message;

import com.halaqa.halaqabackend.group.GroupTestBase;
import com.halaqa.halaqabackend.message.dto.SendMessageRequest;
import com.halaqa.halaqabackend.support.TestImages;
import com.halaqa.halaqabackend.user.entity.User;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpHeaders;
import org.springframework.mock.web.MockMultipartFile;
import tools.jackson.databind.JsonNode;

import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.endsWith;
import static org.hamcrest.Matchers.startsWith;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

class MessageHistoryIntegrationTest extends GroupTestBase {

    @Autowired
    private MessageService messages;

    @Test
    void newestLastInTheEnvelopeWithSystemLines() throws Exception {
        User alex = users.create("Alex Chen");
        User sara = users.create("Sara Haddad");
        String id = createGroup(alex, "History", OPEN, 10);
        join(sara, id);
        String first = text(alex, id, "Pushed the benchmark notes.");
        text(sara, id, "Thanks!", List.of(alex.getId()), first);

        call(sara, "GET", "/api/groups/" + id + "/messages")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.page").value(0))
                .andExpect(jsonPath("$.size").value(50))
                .andExpect(jsonPath("$.total").value(3))
                .andExpect(jsonPath("$.items.length()").value(3))
                .andExpect(jsonPath("$.items[0].type").value("system"))
                .andExpect(jsonPath("$.items[0].author").isEmpty())
                .andExpect(jsonPath("$.items[0].content").value("Sara Haddad joined the group"))
                .andExpect(jsonPath("$.items[1].id").value(first))
                .andExpect(jsonPath("$.items[1].author.id").value(alex.getId()))
                .andExpect(jsonPath("$.items[1].author.initials").value("AC"))
                .andExpect(jsonPath("$.items[1].author.kind").value("USER"))
                .andExpect(jsonPath("$.items[1].author.deleted").value(false))
                .andExpect(jsonPath("$.items[1].time").value(endsWith("Z")))
                .andExpect(jsonPath("$.items[1].replyTo").isEmpty())
                .andExpect(jsonPath("$.items[1].file").isEmpty())
                .andExpect(jsonPath("$.items[1].image").isEmpty())
                .andExpect(jsonPath("$.items[2].content").value("Thanks!"))
                .andExpect(jsonPath("$.items[2].mentions[0]").value(alex.getId()))
                .andExpect(jsonPath("$.items[2].replyTo.id").value(first))
                .andExpect(jsonPath("$.items[2].clientId").isNotEmpty())
                .andExpect(jsonPath("$.items[2].groupId").value(id));
    }

    @Test
    void beforePagesBackwardsWithoutGapsOrRepeats() throws Exception {
        User alex = users.create("Alex Chen");
        String id = createGroup(alex, "Paging", OPEN, 10);
        List<String> sent = new ArrayList<>();
        for (int i = 0; i < 7; i++) {
            sent.add(text(alex, id, "m" + i));
        }

        JsonNode last = read(call(alex, "GET", "/api/groups/" + id + "/messages?limit=3")
                .andExpect(jsonPath("$.size").value(3)).andExpect(jsonPath("$.total").value(7)));
        JsonNode middle = read(call(alex, "GET", "/api/groups/" + id + "/messages?limit=3&before=" + ids(last).getFirst()));
        JsonNode first = read(call(alex, "GET", "/api/groups/" + id + "/messages?limit=3&before=" + ids(middle).getFirst()));

        List<String> all = new ArrayList<>(ids(first));
        all.addAll(ids(middle));
        all.addAll(ids(last));
        assertThat(all).containsExactlyElementsOf(sent);
        assertThat(ids(first)).hasSize(1);
    }

    @Test
    void attachmentsCarrySignedUrls() throws Exception {
        User alex = users.create("Alex Chen");
        String id = createGroup(alex, "Attachments", OPEN, 10);
        String pdf = chatUpload(alex, id, new MockMultipartFile("file", "hw4.pdf", "application/pdf", new byte[]{1, 2}));
        String png = chatUpload(alex, id, new MockMultipartFile("file", "board.png", "image/png",
                TestImages.png(160, 90)));
        messages.send(alex.getId(), id, new SendMessageRequest("c-1", "file", "", pdf, List.of(), null));
        messages.send(alex.getId(), id, new SendMessageRequest("c-2", "image", "the board", png, List.of(), null));

        call(alex, "GET", "/api/groups/" + id + "/messages")
                .andExpect(jsonPath("$.items[0].type").value("file"))
                .andExpect(jsonPath("$.items[0].content").value(""))
                .andExpect(jsonPath("$.items[0].file.id").value(pdf))
                .andExpect(jsonPath("$.items[0].file.name").value("hw4.pdf"))
                .andExpect(jsonPath("$.items[0].file.sizeBytes").value(2))
                .andExpect(jsonPath("$.items[0].file.url").value(startsWith("/api/files/" + pdf + "?exp=")))
                .andExpect(jsonPath("$.items[0].image").isEmpty())
                .andExpect(jsonPath("$.items[1].type").value("image"))
                .andExpect(jsonPath("$.items[1].content").value("the board"))
                .andExpect(jsonPath("$.items[1].image.id").value(png))
                .andExpect(jsonPath("$.items[1].image.title").value("board.png"))
                .andExpect(jsonPath("$.items[1].image.width").value(160))
                .andExpect(jsonPath("$.items[1].image.height").value(90))
                .andExpect(jsonPath("$.items[1].image.url").value(containsString("&sig=")))
                .andExpect(jsonPath("$.items[1].file").isEmpty());
    }

    @Test
    void onlyMembersReadTheThread() throws Exception {
        User alex = users.create("Alex Chen");
        User omar = users.create("Omar Farooq");
        User sara = users.create("Sara Haddad");
        String id = createGroup(alex, "Closed thread", REQUEST, 10);
        requestJoin(sara, id);

        call(omar, "GET", "/api/groups/" + id + "/messages").andExpect(status().isForbidden());
        call(sara, "GET", "/api/groups/" + id + "/messages").andExpect(status().isForbidden());
        call(alex, "GET", "/api/groups/nope/messages")
                .andExpect(status().isNotFound()).andExpect(jsonPath("$.field").value("id"));
        call(alex, "GET", "/api/groups/" + id + "/messages?before=nope")
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.field").value("before"));
        call(alex, "GET", "/api/groups/" + id + "/messages?limit=lots")
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.field").value("limit"));
        call(alex, "GET", "/api/groups/" + id + "/messages?limit=500").andExpect(jsonPath("$.size").value(100));
    }

    @Test
    void openingTheThreadClearsOnlyThatGroupsUnreadRow() throws Exception {
        User alex = users.create("Alex Chen");
        String id = createGroup(alex, "Unread", OPEN, 10);
        String other = createGroup(alex, "Other unread", OPEN, 10);
        unreadRow(alex, id, "MESSAGES");
        unreadRow(alex, other, "MESSAGES");
        unreadRow(alex, id, "MENTION");

        call(alex, "GET", "/api/groups/" + id + "/messages").andExpect(status().isOk());

        assertThat(jdbc.queryForList("select group_id || ':' || type from notifications where user_id = ? order by type, group_id",
                String.class, alex.getId()))
                .containsExactlyInAnyOrder(id + ":MENTION", other + ":MESSAGES");
    }

    private String text(User who, String groupId, String content) {
        return text(who, groupId, content, List.of(), null);
    }

    private String text(User who, String groupId, String content, List<String> mentions, String replyTo) {
        return messages.send(who.getId(), groupId,
                new SendMessageRequest("c-" + UUID.randomUUID().toString().substring(0, 8), "text", content, null, mentions, replyTo));
    }

    private String chatUpload(User who, String groupId, MockMultipartFile file) throws Exception {
        return read(mvc.perform(multipart("/api/groups/" + groupId + "/files").file(file).param("source", "CHAT")
                .header(HttpHeaders.AUTHORIZATION, users.bearer(who))).andExpect(status().isCreated())).get("id").asString();
    }

    private void unreadRow(User user, String groupId, String type) {
        jdbc.update("""
                insert into notifications (id, user_id, group_id, group_name, type, title, target_type, target_id, count)
                values (?, ?, ?, 'g', ?, 't', 'WORKSPACE', ?, ?)""",
                UUID.randomUUID().toString(), user.getId(), groupId, type, groupId, type.equals("MESSAGES") ? 3 : null);
    }

    private static List<String> ids(JsonNode page) {
        List<String> ids = new ArrayList<>();
        page.get("items").forEach(item -> ids.add(item.get("id").asString()));
        return ids;
    }
}
