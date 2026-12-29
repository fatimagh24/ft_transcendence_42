package com.halaqa.halaqabackend.message;

import com.halaqa.halaqabackend.common.exception.ApiException;
import com.halaqa.halaqabackend.group.GroupTestBase;
import com.halaqa.halaqabackend.message.dto.SendMessageRequest;
import com.halaqa.halaqabackend.support.TestImages;
import com.halaqa.halaqabackend.user.entity.User;
import org.assertj.core.api.ThrowableAssert;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpHeaders;
import org.springframework.mock.web.MockMultipartFile;

import java.sql.Timestamp;
import java.util.Arrays;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

class MessageSendIntegrationTest extends GroupTestBase {

    @Autowired
    private MessageService messages;

    @Test
    void aTextMessageIsStoredWithItsMentionsAndBumpsTheGroup() throws Exception {
        User alex = users.create("Alex Chen");
        User sara = users.create("Sara Haddad");
        User omar = users.create("Omar Farooq");
        String id = createGroup(alex, "Send", OPEN, 10);
        join(sara, id);
        Timestamp before = lastActive(id);

        String messageId = messages.send(sara.getId(), id, text("c-1", "@Alex hi",
                List.of(alex.getId(), alex.getId(), omar.getId(), "u-ghost", " "), null));

        assertThat(jdbc.queryForMap("select author_id, type, content, client_id from messages where id = ?", messageId))
                .containsEntry("author_id", sara.getId()).containsEntry("type", "text")
                .containsEntry("content", "@Alex hi").containsEntry("client_id", "c-1");
        String[] mentions = (String[]) jdbc.queryForObject("select mentions from messages where id = ?",
                (rs, n) -> rs.getArray(1).getArray(), messageId);
        assertThat(Arrays.asList(mentions)).containsExactly(alex.getId());
        assertThat(lastActive(id)).isAfter(before);
    }

    @Test
    void theClientNeverWritesASystemLine() throws Exception {
        User alex = users.create("Alex Chen");
        String id = createGroup(alex, "No system", OPEN, 10);

        refused(() -> messages.send(alex.getId(), id, new SendMessageRequest("c-1", "system", "x joined", null, null, null)),
                400, "type");
        refused(() -> messages.send(alex.getId(), id, new SendMessageRequest("c-1", "poll", "?", null, null, null)), 400, "type");
        refused(() -> messages.send(alex.getId(), id, new SendMessageRequest("c-1", null, "?", null, null, null)), 400, "type");
    }

    @Test
    void contentRules() throws Exception {
        User alex = users.create("Alex Chen");
        String id = createGroup(alex, "Content", OPEN, 10);

        refused(() -> messages.send(alex.getId(), id, text("c-1", "   ", null, null)), 400, "content");
        refused(() -> messages.send(alex.getId(), id, text("c-1", "x".repeat(2001), null, null)), 400, "content");
        refused(() -> messages.send(alex.getId(), id, text("x".repeat(37), "hi", null, null)), 400, "clientId");
        assertThat(messages.send(alex.getId(), id, text("c-2", "x".repeat(2000), null, null))).isNotNull();
    }

    @Test
    void everyoneIsForTheOwnerAndLeadersOnly() throws Exception {
        User alex = users.create("Alex Chen");
        User lee = users.create("Lee Park");
        User sara = users.create("Sara Haddad");
        String id = createGroup(alex, "Everyone", OPEN, 10);
        join(lee, id);
        join(sara, id);
        setRole(alex, id, lee, "LEADER");

        refused(() -> messages.send(sara.getId(), id, text("c-1", "@everyone", List.of("everyone"), null)), 403, "mentions");
        messages.send(lee.getId(), id, text("c-2", "@everyone", List.of("everyone"), null));
        messages.send(alex.getId(), id, text("c-3", "@everyone", List.of("everyone"), null));
    }

    @Test
    void nonMembersCannotSend() throws Exception {
        User alex = users.create("Alex Chen");
        User omar = users.create("Omar Farooq");
        String id = createGroup(alex, "Members only", OPEN, 10);

        refused(() -> messages.send(omar.getId(), id, text("c-1", "hi", null, null)), 403, null);
        refused(() -> messages.send(alex.getId(), "nope", text("c-1", "hi", null, null)), 404, "id");
    }

    @Test
    void aReplyMustPointIntoTheSameGroupAndNotAtASystemLine() throws Exception {
        User alex = users.create("Alex Chen");
        User sara = users.create("Sara Haddad");
        String id = createGroup(alex, "Replies", OPEN, 10);
        String other = createGroup(alex, "Elsewhere", OPEN, 10);
        join(sara, id);
        String elsewhere = messages.send(alex.getId(), other, text("c-1", "there", null, null));
        String system = jdbc.queryForObject("select id from messages where group_id = ? and type = 'system'", String.class, id);

        refused(() -> messages.send(alex.getId(), id, text("c-2", "re", null, elsewhere)), 400, "replyToId");
        refused(() -> messages.send(alex.getId(), id, text("c-3", "re", null, system)), 400, "replyToId");
        refused(() -> messages.send(alex.getId(), id, text("c-4", "re", null, "nope")), 400, "replyToId");
    }

    @Test
    void attachmentsMustBeYourOwnUnsentChatFiles() throws Exception {
        User alex = users.create("Alex Chen");
        User sara = users.create("Sara Haddad");
        String id = createGroup(alex, "Attach", OPEN, 10);
        join(sara, id);
        String panel = upload(alex, id, pdf(), "PANEL");
        String alexChat = upload(alex, id, pdf(), "CHAT");
        String sarasChat = upload(sara, id, pdf(), "CHAT");
        String image = upload(sara, id, new MockMultipartFile("file", "a.png", "image/png", TestImages.png(4, 4)), "CHAT");

        refused(() -> messages.send(sara.getId(), id, attach("c-1", "file", null)), 400, "file");
        refused(() -> messages.send(sara.getId(), id, attach("c-2", "file", panel)), 400, "file");
        refused(() -> messages.send(sara.getId(), id, attach("c-3", "file", alexChat)), 400, "file");
        refused(() -> messages.send(sara.getId(), id, attach("c-4", "image", sarasChat)), 400, "file");
        refused(() -> messages.send(sara.getId(), id, new SendMessageRequest("c-5", "text", "hi", sarasChat, null, null)),
                400, "file");

        messages.send(sara.getId(), id, attach("c-6", "file", sarasChat));
        messages.send(sara.getId(), id, attach("c-7", "image", image));
        refused(() -> messages.send(sara.getId(), id, attach("c-8", "file", sarasChat)), 400, "file");
    }

    @Test
    void aRetryWithTheSameClientIdStoresOneMessage() throws Exception {
        User alex = users.create("Alex Chen");
        User sara = users.create("Sara Haddad");
        String id = createGroup(alex, "Retry", OPEN, 10);
        join(sara, id);

        String first = messages.send(alex.getId(), id, text("c-same", "hello", null, null));
        String again = messages.send(alex.getId(), id, text("c-same", "hello", null, null));

        assertThat(again).isEqualTo(first);
        assertThat(jdbc.queryForObject("select count(*) from messages where group_id = ? and client_id = 'c-same'",
                Long.class, id)).isEqualTo(1);
        refused(() -> messages.send(sara.getId(), id, text("c-same", "mine", null, null)), 400, "clientId");
    }

    private static SendMessageRequest text(String clientId, String content, List<String> mentions, String replyTo) {
        return new SendMessageRequest(clientId, "text", content, null, mentions, replyTo);
    }

    private static SendMessageRequest attach(String clientId, String type, String fileId) {
        return new SendMessageRequest(clientId, type, "", fileId, List.of(), null);
    }

    private static MockMultipartFile pdf() {
        return new MockMultipartFile("file", "a.pdf", "application/pdf", new byte[]{1});
    }

    private String upload(User who, String groupId, MockMultipartFile file, String source) throws Exception {
        return read(mvc.perform(multipart("/api/groups/" + groupId + "/files").file(file).param("source", source)
                .header(HttpHeaders.AUTHORIZATION, users.bearer(who))).andExpect(status().isCreated())).get("id").asString();
    }

    private Timestamp lastActive(String groupId) {
        return jdbc.queryForObject("select last_active_at from groups where id = ?", Timestamp.class, groupId);
    }

    private static void refused(ThrowableAssert.ThrowingCallable call, int status, String field) {
        assertThatThrownBy(call).isInstanceOfSatisfying(ApiException.class, e -> {
            assertThat(e.getStatus().value()).isEqualTo(status);
            assertThat(e.getField()).isEqualTo(field);
        });
    }
}
