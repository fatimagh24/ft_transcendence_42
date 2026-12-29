package com.halaqa.halaqabackend.notification;

import com.halaqa.halaqabackend.user.entity.User;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpHeaders;
import org.springframework.mock.web.MockMultipartFile;

import java.nio.charset.StandardCharsets;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

class PeopleNotificationsIntegrationTest extends NotificationTestBase {

    @Test
    void requestAndAcceptNotifyTheOtherPerson() throws Exception {
        User sara = users.create("Sara Haddad");
        User omar = users.create("Omar Farooq");

        String rid = read(call(sara, "POST", "/api/me/connections/requests", "{\"userId\":\"" + omar.getId() + "\"}")
                .andExpect(status().isCreated())).get("id").asString();
        assertThat(typed(omar, "CONNECTION")).containsExactly("Sara Haddad sent you a connection request");
        assertThat(target(omar, "Sara Haddad sent you a connection request")).isEqualTo("PROFILE:" + sara.getId());

        call(omar, "POST", "/api/me/connections/requests/" + rid + "/accept").andExpect(status().isOk());
        assertThat(typed(sara, "CONNECTION")).containsExactly("Omar Farooq accepted your connection request");
        assertThat(target(sara, "Omar Farooq accepted your connection request")).isEqualTo("PROFILE:" + omar.getId());
        assertThat(typed(omar, "CONNECTION")).hasSize(1);
    }

    @Test
    void declineIsSilent() throws Exception {
        User sara = users.create("Sara Haddad");
        User omar = users.create("Omar Farooq");
        String rid = read(call(sara, "POST", "/api/me/connections/requests", "{\"userId\":\"" + omar.getId() + "\"}"))
                .get("id").asString();

        call(omar, "POST", "/api/me/connections/requests/" + rid + "/decline").andExpect(status().isOk());

        assertThat(typed(sara, "CONNECTION")).isEmpty();
    }

    @Test
    void panelFilesTellEveryoneButTheUploaderAndChatFilesNobody() throws Exception {
        User lina = users.create("Lina Saleh");
        User sara = users.create("Sara Haddad");
        String groupId = createGroup(lina, "Graphs", OPEN, 10);
        join(sara, groupId);

        String id = upload(lina, groupId, "notes.txt", "PANEL");
        upload(sara, groupId, "chat.txt", "CHAT");

        assertThat(typed(sara, "FILE_ADDED")).containsExactly("Lina Saleh added notes.txt to Graphs");
        assertThat(target(sara, "Lina Saleh added notes.txt to Graphs")).isEqualTo("WORKSPACE:" + groupId);
        assertThat(typed(lina, "FILE_ADDED")).isEmpty();
        call(lina, "DELETE", "/api/groups/" + groupId + "/files/" + id).andExpect(status().isOk());
        assertThat(typed(sara, "FILE_REMOVED")).containsExactly("Lina Saleh removed notes.txt from Graphs");
        assertThat(typed(lina, "FILE_REMOVED")).isEmpty();
    }

    private String upload(User who, String groupId, String name, String source) throws Exception {
        MockMultipartFile file = new MockMultipartFile("file", name, "text/plain",
                "Bellman-Ford notes".getBytes(StandardCharsets.UTF_8));
        return read(mvc.perform(multipart("/api/groups/" + groupId + "/files").file(file).param("source", source)
                        .header(HttpHeaders.AUTHORIZATION, users.bearer(who)))
                .andExpect(status().is2xxSuccessful())).get("id").asString();
    }
}
