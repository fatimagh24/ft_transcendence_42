package com.halaqa.halaqabackend.connection;

import com.halaqa.halaqabackend.support.IntegrationTest;
import com.halaqa.halaqabackend.user.PresenceTracker;
import com.halaqa.halaqabackend.user.entity.User;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.ResultActions;
import tools.jackson.databind.JsonNode;

import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.Callable;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.endsWith;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

class ConnectionIntegrationTest extends IntegrationTest {

    @Autowired
    private PresenceTracker tracker;

    @Test
    void requestThenAcceptMakesASymmetricConnection() throws Exception {
        User sara = users.create("Sara Haddad");
        User omar = users.create("Omar Farooq");
        jdbc.update("update users set tagline = 'CS junior' where id = ?", sara.getId());

        String rid = read(request(sara, omar.getId())
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.user.id").value(omar.getId()))
                .andExpect(jsonPath("$.user.initials").value("OF"))
                .andExpect(jsonPath("$.tagline").value(""))
                .andExpect(jsonPath("$.presence").value("OFFLINE"))
                .andExpect(jsonPath("$.direction").value("OUTGOING"))
                .andExpect(jsonPath("$.requestedAt").value(endsWith("Z")))).get("id").asString();

        call(sara, "GET", "/api/me/connections/requests")
                .andExpect(jsonPath("$.incoming.length()").value(0))
                .andExpect(jsonPath("$.outgoing[0].id").value(rid));
        call(omar, "GET", "/api/me/connections/requests")
                .andExpect(jsonPath("$.incoming[0].id").value(rid))
                .andExpect(jsonPath("$.incoming[0].user.id").value(sara.getId()))
                .andExpect(jsonPath("$.incoming[0].tagline").value("CS junior"))
                .andExpect(jsonPath("$.incoming[0].direction").value("INCOMING"))
                .andExpect(jsonPath("$.outgoing.length()").value(0));
        call(sara, "GET", "/api/users/" + omar.getId())
                .andExpect(jsonPath("$.connection.status").value("PENDING_OUT"))
                .andExpect(jsonPath("$.connection.requestId").value(rid));

        call(omar, "POST", "/api/me/connections/requests/" + rid + "/accept")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.user.id").value(sara.getId()))
                .andExpect(jsonPath("$.tagline").value("CS junior"))
                .andExpect(jsonPath("$.connectedAt").value(endsWith("Z")));

        call(sara, "GET", "/api/me/connections")
                .andExpect(jsonPath("$.length()").value(1)).andExpect(jsonPath("$[0].user.id").value(omar.getId()));
        call(omar, "GET", "/api/me/connections")
                .andExpect(jsonPath("$.length()").value(1)).andExpect(jsonPath("$[0].user.id").value(sara.getId()));
        call(sara, "GET", "/api/me/connections/requests").andExpect(jsonPath("$.outgoing.length()").value(0));
        call(sara, "GET", "/api/users/" + omar.getId()).andExpect(jsonPath("$.connection.status").value("CONNECTED"));
        assertThat(jdbc.queryForObject("select count(*) from connections where user_a_id < user_b_id and ? in (user_a_id, user_b_id)",
                Long.class, sara.getId())).isEqualTo(1);
    }

    @Test
    void conflictsNameTheStatus() throws Exception {
        User sara = users.create("Sara Haddad");
        User omar = users.create("Omar Farooq");
        User lee = users.create("Lee Park");

        request(sara, omar.getId()).andExpect(status().isCreated());
        request(sara, omar.getId())
                .andExpect(status().isConflict()).andExpect(jsonPath("$.field").value("status"))
                .andExpect(jsonPath("$.message").value("Request already sent"));
        request(omar, sara.getId())
                .andExpect(status().isConflict()).andExpect(jsonPath("$.field").value("status"))
                .andExpect(jsonPath("$.message").value("This person already sent you a request — accept it instead"));

        String rid = read(request(lee, sara.getId())).get("id").asString();
        call(sara, "POST", "/api/me/connections/requests/" + rid + "/accept").andExpect(status().isOk());
        request(lee, sara.getId())
                .andExpect(status().isConflict()).andExpect(jsonPath("$.message").value("You are already connected"));
        assertThat(jdbc.queryForObject("select count(*) from connection_requests where from_user_id = ? or to_user_id = ?",
                Long.class, omar.getId(), omar.getId())).isEqualTo(1);
    }

    @Test
    void badTargets() throws Exception {
        User sara = users.create("Sara Haddad");
        User gone = users.create("Gone Person");
        jdbc.update("update users set deleted_at = now() where id = ?", gone.getId());

        request(sara, sara.getId()).andExpect(status().isBadRequest()).andExpect(jsonPath("$.field").value("userId"));
        call(sara, "POST", "/api/me/connections/requests", "{}")
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.field").value("userId"));
        request(sara, "nope").andExpect(status().isNotFound()).andExpect(jsonPath("$.field").value("userId"));
        request(sara, gone.getId()).andExpect(status().isNotFound());
        mvc.perform(get("/api/me/connections")).andExpect(status().isUnauthorized());
    }

    @Test
    void onlyTheRightSideAnswersARequest() throws Exception {
        User sara = users.create("Sara Haddad");
        User omar = users.create("Omar Farooq");
        User lee = users.create("Lee Park");
        String rid = read(request(sara, omar.getId())).get("id").asString();
        String base = "/api/me/connections/requests/" + rid;

        call(sara, "POST", base + "/accept")
                .andExpect(status().isForbidden()).andExpect(jsonPath("$.field").value("id"));
        call(sara, "POST", base + "/decline").andExpect(status().isForbidden());
        call(omar, "DELETE", base)
                .andExpect(status().isForbidden()).andExpect(jsonPath("$.message").value("You can only cancel requests you sent"));
        for (String attempt : List.of("POST " + base + "/accept", "POST " + base + "/decline", "DELETE " + base)) {
            String[] parts = attempt.split(" ");
            call(lee, parts[0], parts[1]).andExpect(status().isNotFound()).andExpect(jsonPath("$.field").value("id"));
        }
        call(omar, "POST", "/api/me/connections/requests/nope/accept").andExpect(status().isNotFound());
        assertThat(jdbc.queryForObject("select count(*) from connection_requests where id = ?", Long.class, rid)).isEqualTo(1);
    }

    @Test
    void declineIsSilentAndTheyMayAskAgain() throws Exception {
        User sara = users.create("Sara Haddad");
        User omar = users.create("Omar Farooq");
        String rid = read(request(sara, omar.getId())).get("id").asString();

        call(omar, "POST", "/api/me/connections/requests/" + rid + "/decline")
                .andExpect(status().isOk()).andExpect(jsonPath("$.id").value(rid));

        call(sara, "GET", "/api/me/connections/requests").andExpect(jsonPath("$.outgoing.length()").value(0));
        request(sara, omar.getId()).andExpect(status().isCreated());
    }

    @Test
    void cancelAndRemove() throws Exception {
        User sara = users.create("Sara Haddad");
        User omar = users.create("Omar Farooq");
        String rid = read(request(sara, omar.getId())).get("id").asString();
        call(sara, "DELETE", "/api/me/connections/requests/" + rid)
                .andExpect(status().isOk()).andExpect(jsonPath("$.id").value(rid));
        call(omar, "GET", "/api/me/connections/requests").andExpect(jsonPath("$.incoming.length()").value(0));

        String again = read(request(sara, omar.getId())).get("id").asString();
        call(omar, "POST", "/api/me/connections/requests/" + again + "/accept").andExpect(status().isOk());

        call(omar, "DELETE", "/api/me/connections/" + sara.getId())
                .andExpect(status().isOk()).andExpect(jsonPath("$.userId").value(sara.getId()));
        call(sara, "GET", "/api/me/connections").andExpect(jsonPath("$.length()").value(0));
        call(sara, "DELETE", "/api/me/connections/" + omar.getId())
                .andExpect(status().isNotFound()).andExpect(jsonPath("$.field").value("userId"));
    }

    @Test
    void twoCrossingRequestsStoreOnlyOne() throws Exception {
        for (int round = 0; round < 5; round++) {
            User a = users.create("Racer A");
            User b = users.create("Racer B");
            CountDownLatch start = new CountDownLatch(1);
            List<Future<Integer>> results = new ArrayList<>();
            try (ExecutorService pool = Executors.newFixedThreadPool(2)) {
                for (User[] pair : List.of(new User[]{a, b}, new User[]{b, a})) {
                    Callable<Integer> attempt = () -> {
                        start.await();
                        return request(pair[0], pair[1].getId()).andReturn().getResponse().getStatus();
                    };
                    results.add(pool.submit(attempt));
                }
                start.countDown();
                List<Integer> statuses = List.of(results.get(0).get(), results.get(1).get());
                assertThat(statuses).containsExactlyInAnyOrder(201, 409);
            }
            assertThat(jdbc.queryForObject("select count(*) from connection_requests where from_user_id in (?, ?)",
                    Long.class, a.getId(), b.getId())).isEqualTo(1);
        }
    }

    @Test
    void rowsCarryPresenceAndHideDeletedAccounts() throws Exception {
        User sara = users.create("Sara Haddad");
        User omar = users.create("Omar Farooq");
        User lee = users.create("Lee Park");
        connect(sara, omar);
        connect(sara, lee);
        jdbc.update("update users set presence = 'DND' where id = ?", omar.getId());
        tracker.connected(omar.getId(), "test-session-" + omar.getId());
        try {
            call(sara, "GET", "/api/me/connections")
                    .andExpect(jsonPath("$.length()").value(2))
                    .andExpect(jsonPath("$[?(@.user.id == '" + omar.getId() + "')].presence").value("DND"))
                    .andExpect(jsonPath("$[?(@.user.id == '" + lee.getId() + "')].presence").value("OFFLINE"));
        } finally {
            tracker.disconnected("test-session-" + omar.getId());
        }

        jdbc.update("update users set deleted_at = now() where id = ?", lee.getId());
        call(sara, "GET", "/api/me/connections").andExpect(jsonPath("$.length()").value(1));
    }

    private void connect(User from, User to) throws Exception {
        String rid = read(request(from, to.getId())).get("id").asString();
        call(to, "POST", "/api/me/connections/requests/" + rid + "/accept").andExpect(status().isOk());
    }

    private ResultActions request(User from, String toId) throws Exception {
        return call(from, "POST", "/api/me/connections/requests", "{\"userId\":\"" + toId + "\"}");
    }

    private ResultActions call(User who, String method, String path) throws Exception {
        return call(who, method, path, null);
    }

    private ResultActions call(User who, String method, String path, String body) throws Exception {
        var request = switch (method) {
            case "GET" -> get(path);
            case "POST" -> post(path);
            case "DELETE" -> delete(path);
            default -> throw new IllegalArgumentException(method);
        };
        request.header(HttpHeaders.AUTHORIZATION, users.bearer(who));
        if (body != null) {
            request.contentType(MediaType.APPLICATION_JSON).content(body);
        }
        return mvc.perform(request);
    }

    private JsonNode read(ResultActions result) throws Exception {
        return json.readTree(result.andReturn().getResponse().getContentAsString());
    }
}
