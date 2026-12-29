package com.halaqa.halaqabackend.group;

import com.halaqa.halaqabackend.user.entity.User;
import org.junit.jupiter.api.Test;

import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.Callable;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

class JoinRequestIntegrationTest extends GroupTestBase {

    @Test
    void requestIsIdempotentAndListedOldestFirstForLeadersOnly() throws Exception {
        User alex = users.create("Alex Chen");
        User sara = users.create("Sara Haddad");
        User omar = users.create("Omar Farooq");
        String id = createGroup(alex, "Ask me", REQUEST, 10);

        String first = requestJoin(sara, id);
        assertThat(requestJoin(sara, id)).isEqualTo(first);
        String second = requestJoin(omar, id);
        // Two requests can land on the same microsecond, or the WSL clock can step back between them.
        jdbc.update("UPDATE join_requests SET requested_at = now() - interval '1 minute' WHERE id = ?", first);
        jdbc.update("UPDATE join_requests SET requested_at = now() WHERE id = ?", second);

        call(alex, "GET", "/api/groups/" + id + "/join-requests")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(2))
                .andExpect(jsonPath("$[0].id").value(first))
                .andExpect(jsonPath("$[0].groupId").value(id))
                .andExpect(jsonPath("$[0].user.name").value("Sara Haddad"))
                .andExpect(jsonPath("$[0].tagline").value(""))
                .andExpect(jsonPath("$[0].requestedAt").isNotEmpty())
                .andExpect(jsonPath("$[1].user.id").value(omar.getId()));
        call(sara, "GET", "/api/groups/" + id + "/join-requests").andExpect(status().isForbidden());
        call(alex, "GET", "/api/me/groups").andExpect(jsonPath("$[0].pendingRequests").value(2));

        call(alex, "POST", "/api/groups/" + id + "/join-requests").andExpect(status().isConflict());
        String open = createGroup(alex, "Open one", OPEN, 10);
        call(sara, "POST", "/api/groups/" + open + "/join-requests")
                .andExpect(status().isConflict()).andExpect(jsonPath("$.field").value("membershipType"));
    }

    @Test
    void approveAddsTheMemberAndRejectDropsTheRequest() throws Exception {
        User alex = users.create("Alex Chen");
        User sara = users.create("Sara Haddad");
        User omar = users.create("Omar Farooq");
        String id = createGroup(alex, "Decide", REQUEST, 10);
        String saras = requestJoin(sara, id);
        String omars = requestJoin(omar, id);

        call(alex, "POST", "/api/groups/" + id + "/join-requests/" + saras + "/approve")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.id").value(saras))
                .andExpect(jsonPath("$.approved").value(true))
                .andExpect(jsonPath("$.seats.capacity").value(10))
                .andExpect(jsonPath("$.seats.memberCount").value(2))
                .andExpect(jsonPath("$.seats.isFull").value(false))
                .andExpect(jsonPath("$.seats.seatsLeft").value(8));
        call(alex, "POST", "/api/groups/" + id + "/join-requests/" + omars + "/reject")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.rejected").value(true));
        call(alex, "POST", "/api/groups/" + id + "/join-requests/" + omars + "/reject")
                .andExpect(status().isNotFound());

        call(sara, "GET", "/api/groups/" + id + "/members").andExpect(status().isOk());
        call(omar, "GET", "/api/groups/" + id + "/members").andExpect(status().isForbidden());
        call(alex, "GET", "/api/groups/" + id + "/join-requests").andExpect(jsonPath("$.length()").value(0));
        assertThat(systemMessages(id, "Sara Haddad joined the group")).isEqualTo(1);
    }

    @Test
    void approvingPastCapacityLeavesTheRequestPending() throws Exception {
        User alex = users.create("Alex Chen");
        User sara = users.create("Sara Haddad");
        User omar = users.create("Omar Farooq");
        String id = createGroup(alex, "Tiny", REQUEST, 2);
        String saras = requestJoin(sara, id);
        String omars = requestJoin(omar, id);
        call(alex, "POST", "/api/groups/" + id + "/join-requests/" + saras + "/approve").andExpect(status().isOk());

        call(alex, "POST", "/api/groups/" + id + "/join-requests/" + omars + "/approve")
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.field").value("capacity"));
        call(alex, "GET", "/api/groups/" + id + "/join-requests")
                .andExpect(jsonPath("$.length()").value(1))
                .andExpect(jsonPath("$[0].id").value(omars));

        User late = users.create("Late Comer");
        call(late, "POST", "/api/groups/" + id + "/join-requests")
                .andExpect(status().isConflict()).andExpect(jsonPath("$.field").value("capacity"));
    }

    @Test
    void aRequestFromAnotherGroupIsNotFound() throws Exception {
        User alex = users.create("Alex Chen");
        User sara = users.create("Sara Haddad");
        String mine = createGroup(alex, "Mine", REQUEST, 10);
        String other = createGroup(users.create("Other Owner"), "Theirs", REQUEST, 10);
        String theirs = requestJoin(sara, other);

        call(alex, "POST", "/api/groups/" + mine + "/join-requests/" + theirs + "/approve")
                .andExpect(status().isNotFound());
    }

    // Many people race for the one free seat: the group row lock lets exactly one in.
    @Test
    void theLastSeatGoesToExactlyOnePerson() throws Exception {
        User alex = users.create("Alex Chen");
        String id = createGroup(alex, "Last seat", OPEN, 2);
        List<User> racers = new ArrayList<>();
        for (int i = 0; i < 8; i++) {
            racers.add(users.create("Racer " + i));
        }

        CountDownLatch start = new CountDownLatch(1);
        List<Future<Integer>> results = new ArrayList<>();
        try (ExecutorService pool = Executors.newFixedThreadPool(racers.size())) {
            for (User racer : racers) {
                Callable<Integer> attempt = () -> {
                    start.await();
                    return call(racer, "POST", "/api/groups/" + id + "/join").andReturn().getResponse().getStatus();
                };
                results.add(pool.submit(attempt));
            }
            start.countDown();
            List<Integer> statuses = new ArrayList<>();
            for (Future<Integer> result : results) {
                statuses.add(result.get());
            }
            assertThat(statuses).filteredOn(s -> s == 200).hasSize(1);
            assertThat(statuses).filteredOn(s -> s == 409).hasSize(racers.size() - 1);
        }
        assertThat(jdbc.queryForObject("select count(*) from group_members where group_id = ?", Long.class, id))
                .isEqualTo(2);
    }
}
