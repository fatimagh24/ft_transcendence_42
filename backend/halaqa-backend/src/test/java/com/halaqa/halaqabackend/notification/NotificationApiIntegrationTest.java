package com.halaqa.halaqabackend.notification;

import com.halaqa.halaqabackend.group.GroupTestBase;
import com.halaqa.halaqabackend.notification.entity.NotificationType;
import com.halaqa.halaqabackend.notification.entity.TargetType;
import com.halaqa.halaqabackend.user.entity.User;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;

import java.sql.Timestamp;
import java.time.Instant;
import java.util.List;

import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

class NotificationApiIntegrationTest extends GroupTestBase {

    @Autowired
    private NotificationService notifications;

    @Test
    void listIsNewestFirstAndHidesHeldRows() throws Exception {
        User sara = users.create("Sara Haddad");
        User omar = users.create("Omar Farooq");
        String older = emit(sara, omar, "first");
        String newer = emit(sara, omar, "second");
        String held = emit(sara, omar, "held");
        jdbc.update("update notifications set held = true where id = ?", held);
        jdbc.update("update notifications set deliver_at = ? where id = ?",
                Timestamp.from(Instant.now().minusSeconds(60)), older);

        call(omar, "GET", "/api/me/notifications")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(2))
                .andExpect(jsonPath("$[0].id").value(newer))
                .andExpect(jsonPath("$[0].title").value("second"))
                .andExpect(jsonPath("$[0].actor.name").value("Sara Haddad"))
                .andExpect(jsonPath("$[0].count").isEmpty())
                .andExpect(jsonPath("$[1].id").value(older));
        call(sara, "GET", "/api/me/notifications").andExpect(jsonPath("$.length()").value(0));
    }

    @Test
    void readByIdsOrAll() throws Exception {
        User sara = users.create("Sara Haddad");
        User omar = users.create("Omar Farooq");
        String a = emit(sara, omar, "a");
        String b = emit(sara, omar, "b");
        String saras = emit(omar, sara, "not omar's");

        call(omar, "POST", "/api/me/notifications/read", "{\"ids\":[\"" + a + "\",\"" + saras + "\",\"nope\"]}")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[?(@.id == '" + a + "')].read").value(true))
                .andExpect(jsonPath("$[?(@.id == '" + b + "')].read").value(false));
        call(sara, "GET", "/api/me/notifications").andExpect(jsonPath("$[0].read").value(false));

        call(omar, "POST", "/api/me/notifications/read", "{\"all\":true}")
                .andExpect(jsonPath("$[0].read").value(true))
                .andExpect(jsonPath("$[1].read").value(true));
    }

    @Test
    void readNeedsIdsOrAll() throws Exception {
        User omar = users.create("Omar Farooq");
        call(omar, "POST", "/api/me/notifications/read", "{}")
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.field").value("ids"));
        call(omar, "POST", "/api/me/notifications/read", "{\"ids\":\"n-1\"}")
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.field").value("ids"));
        call(omar, "POST", "/api/me/notifications/read", "{\"all\":false}")
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.field").value("all"));
    }

    @Test
    void deleteOnlyMine() throws Exception {
        User sara = users.create("Sara Haddad");
        User omar = users.create("Omar Farooq");
        String mine = emit(sara, omar, "mine");
        String keep = emit(sara, omar, "keep");
        String saras = emit(omar, sara, "hers");

        call(omar, "DELETE", "/api/me/notifications/" + saras)
                .andExpect(status().isNotFound()).andExpect(jsonPath("$.field").value("id"));
        call(omar, "DELETE", "/api/me/notifications/" + mine)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(1))
                .andExpect(jsonPath("$[0].id").value(keep));
    }

    @Test
    void signInRequired() throws Exception {
        mvc.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get("/api/me/notifications"))
                .andExpect(status().isUnauthorized());
    }

    private String emit(User from, User to, String title) {
        notifications.emit(new Draft(NotificationType.CONNECTION, title, null, null, from.getId(),
                TargetType.PROFILE, from.getId()), List.of(to.getId()));
        return jdbc.queryForObject("select id from notifications where user_id = ? and title = ?", String.class,
                to.getId(), title);
    }
}
