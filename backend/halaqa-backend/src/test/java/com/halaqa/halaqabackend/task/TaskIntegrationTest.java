package com.halaqa.halaqabackend.task;

import com.halaqa.halaqabackend.group.GroupTestBase;
import com.halaqa.halaqabackend.support.StompTestClient;
import com.halaqa.halaqabackend.user.entity.User;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.test.web.servlet.ResultActions;
import tools.jackson.databind.JsonNode;

import java.sql.Timestamp;
import java.util.List;
import java.util.concurrent.BlockingQueue;
import java.util.concurrent.TimeUnit;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.endsWith;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

class TaskIntegrationTest extends GroupTestBase {

    private static final String DUE = "2026-12-01T21:00:00Z";

    private User alex;
    private User lee;
    private User sara;
    private User nora;
    private User omar;
    private String id;

    // alex owns, lee leads, sara and nora are members, omar is outside.
    @BeforeEach
    void group() throws Exception {
        alex = users.create("Alex Chen");
        lee = users.create("Lee Park");
        sara = users.create("Sara Haddad");
        nora = users.create("Nora Saleh");
        omar = users.create("Omar Farooq");
        id = createGroup(alex, "Tasks", OPEN, 10);
        join(lee, id);
        join(sara, id);
        join(nora, id);
        setRole(alex, id, lee, "LEADER");
    }

    @Test
    void aLeaderCreatesATaskInTheContractShape() throws Exception {
        Timestamp before = lastActive();

        call(lee, "POST", tasks(), body("Write up Bellman-Ford", sara.getId(), DUE))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.groupId").value(id))
                .andExpect(jsonPath("$.groupName").value("Tasks"))
                .andExpect(jsonPath("$.title").value("Write up Bellman-Ford"))
                .andExpect(jsonPath("$.assignee.id").value(sara.getId()))
                .andExpect(jsonPath("$.assignee.initials").value("SH"))
                .andExpect(jsonPath("$.status").value("IN_PROGRESS"))
                .andExpect(jsonPath("$.dueAt").value(DUE))
                .andExpect(jsonPath("$.createdBy.id").value(lee.getId()))
                .andExpect(jsonPath("$.createdAt").value(endsWith("Z")));
        call(alex, "POST", tasks(), body("Everyone reads ch. 24", null, DUE))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.assignee").isEmpty());
        assertThat(lastActive()).isAfter(before);
    }

    @Test
    void onlyLeadersCreateEditAndDelete() throws Exception {
        String task = create(sara.getId());

        call(sara, "POST", tasks(), body("Mine", sara.getId(), DUE)).andExpect(status().isForbidden());
        call(omar, "POST", tasks(), body("Outside", null, DUE)).andExpect(status().isForbidden());
        for (String patch : List.of("{\"title\":\"x\"}", "{\"dueAt\":\"" + DUE + "\"}", "{\"assigneeId\":null}")) {
            call(sara, "PATCH", task(task), patch).andExpect(status().isForbidden());
        }
        call(omar, "PATCH", task(task), "{\"status\":\"DONE\"}").andExpect(status().isForbidden());
        call(sara, "DELETE", task(task)).andExpect(status().isForbidden());
        call(omar, "DELETE", task(task)).andExpect(status().isForbidden());
        call(omar, "GET", tasks()).andExpect(status().isForbidden());

        call(lee, "PATCH", task(task), "{\"title\":\"Renamed\",\"assigneeId\":\"" + nora.getId() + "\"}")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.title").value("Renamed"))
                .andExpect(jsonPath("$.assignee.id").value(nora.getId()));
        call(lee, "DELETE", task(task)).andExpect(status().isOk()).andExpect(jsonPath("$.id").value(task));
        assertThat(jdbc.queryForObject("select count(*) from tasks where id = ?", Long.class, task)).isZero();
    }

    @Test
    void onlyTheAssigneeFinishesOrReopensEvenAgainstALeader() throws Exception {
        String saras = create(sara.getId());
        String alexes = create(alex.getId());

        call(nora, "PATCH", task(saras), "{\"status\":\"DONE\"}")
                .andExpect(status().isForbidden()).andExpect(jsonPath("$.field").value("status"));
        call(alex, "PATCH", task(saras), "{\"status\":\"DONE\"}").andExpect(status().isForbidden());
        call(lee, "PATCH", task(saras), "{\"status\":\"DONE\"}").andExpect(status().isForbidden());

        call(sara, "PATCH", task(saras), "{\"status\":\"DONE\"}")
                .andExpect(status().isOk()).andExpect(jsonPath("$.status").value("DONE"));
        call(nora, "PATCH", task(saras), "{\"status\":\"IN_PROGRESS\"}").andExpect(status().isForbidden());
        call(sara, "PATCH", task(saras), "{\"status\":\"IN_PROGRESS\"}")
                .andExpect(status().isOk()).andExpect(jsonPath("$.status").value("IN_PROGRESS"));
        call(alex, "PATCH", task(alexes), "{\"status\":\"DONE\"}").andExpect(status().isOk());
    }

    @Test
    void anyMemberFinishesAnEveryoneTask() throws Exception {
        String everyone = create(null);

        call(nora, "PATCH", task(everyone), "{\"status\":\"DONE\"}").andExpect(status().isOk());
        call(sara, "PATCH", task(everyone), "{\"status\":\"IN_PROGRESS\"}").andExpect(status().isOk());
        call(omar, "PATCH", task(everyone), "{\"status\":\"DONE\"}").andExpect(status().isForbidden());
    }

    @Test
    void inputIsValidatedWithTheField() throws Exception {
        String task = create(sara.getId());

        expect400(call(lee, "POST", tasks(), "{\"title\":\"No deadline\",\"assigneeId\":null}"), "dueAt");
        expect400(call(lee, "POST", tasks(), body("Bad date", null, "next friday")), "dueAt");
        expect400(call(lee, "POST", tasks(), body("  ", null, DUE)), "title");
        expect400(call(lee, "POST", tasks(), body("x".repeat(81), null, DUE)), "title");
        expect400(call(lee, "POST", tasks(), body("Outsider", omar.getId(), DUE)), "assigneeId");
        expect400(call(lee, "PATCH", task(task), "{\"dueAt\":null}"), "dueAt");
        expect400(call(sara, "PATCH", task(task), "{\"status\":\"TODO\"}"), "status");
        expect400(call(lee, "PATCH", task(task), "{\"priority\":\"high\"}"), "priority");
        call(lee, "PATCH", task("nope"), "{\"title\":\"x\"}")
                .andExpect(status().isNotFound()).andExpect(jsonPath("$.field").value("id"));
        call(lee, "GET", "/api/groups/nope/tasks").andExpect(status().isNotFound());
        assertThat(jdbc.queryForObject("select title from tasks where id = ?", String.class, task)).isEqualTo("Task");
    }

    @Test
    void aTaskFromAnotherGroupIsNotFoundHere() throws Exception {
        String other = createGroup(alex, "Other tasks", OPEN, 10);
        String elsewhere = read(call(alex, "POST", "/api/groups/" + other + "/tasks", body("There", null, DUE))).get("id").asString();

        call(alex, "PATCH", task(elsewhere), "{\"title\":\"x\"}").andExpect(status().isNotFound());
        call(alex, "DELETE", task(elsewhere)).andExpect(status().isNotFound());
    }

    @Test
    void tenOpenTasksPerPersonAndEveryoneCountsAgainstNobody() throws Exception {
        for (int i = 0; i < 10; i++) {
            create(sara.getId());
        }
        call(lee, "POST", tasks(), body("Eleventh", sara.getId(), DUE))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.field").value("assigneeId"))
                .andExpect(jsonPath("$.message").value("Sara Haddad already has 10 open tasks"));
        create(null);

        String norasTask = create(nora.getId());
        call(lee, "PATCH", task(norasTask), "{\"assigneeId\":\"" + sara.getId() + "\"}").andExpect(status().isConflict());

        String first = jdbc.queryForObject("select id from tasks where assignee_id = ? order by created_at limit 1",
                String.class, sara.getId());
        call(sara, "PATCH", task(first), "{\"status\":\"DONE\"}").andExpect(status().isOk());
        call(lee, "PATCH", task(first), "{\"title\":\"Still hers\"}").andExpect(status().isOk());
        create(sara.getId());
        call(sara, "PATCH", task(first), "{\"status\":\"IN_PROGRESS\"}")
                .andExpect(status().isConflict()).andExpect(jsonPath("$.field").value("assigneeId"));
    }

    @Test
    void membersSeeOnlyTheDeadlinesTheyMayFinish() throws Exception {
        create(sara.getId());
        create(nora.getId());
        create(null);

        call(sara, "GET", tasks())
                .andExpect(jsonPath("$.length()").value(3))
                .andExpect(jsonPath("$[0].assignee.id").value(sara.getId()))
                .andExpect(jsonPath("$[0].dueAt").value(DUE))
                .andExpect(jsonPath("$[1].assignee.id").value(nora.getId()))
                .andExpect(jsonPath("$[1].dueAt").isEmpty())
                .andExpect(jsonPath("$[2].assignee").isEmpty())
                .andExpect(jsonPath("$[2].dueAt").value(DUE));
        call(lee, "GET", tasks())
                .andExpect(jsonPath("$[1].dueAt").value(DUE));
    }

    @Test
    void myTasksAreMineAndEveryonesAcrossMyGroupsSoonestFirst() throws Exception {
        String other = createGroup(alex, "Second board", OPEN, 10);
        join(sara, other);
        String gone = createGroup(alex, "Left board", OPEN, 10);
        join(sara, gone);
        String later = create(sara.getId(), "2026-12-20T09:00:00Z");
        create(nora.getId(), "2026-12-02T09:00:00Z");
        String soon = read(call(alex, "POST", "/api/groups/" + other + "/tasks",
                body("Everyone, other board", null, "2026-12-05T09:00:00Z"))).get("id").asString();
        call(alex, "POST", "/api/groups/" + gone + "/tasks", body("Left behind", sara.getId(), "2026-12-01T09:00:00Z"))
                .andExpect(status().isCreated());
        call(sara, "POST", "/api/groups/" + gone + "/leave").andExpect(status().isOk());

        call(sara, "GET", "/api/me/tasks")
                .andExpect(jsonPath("$.length()").value(2))
                .andExpect(jsonPath("$[0].id").value(soon))
                .andExpect(jsonPath("$[0].groupName").value("Second board"))
                .andExpect(jsonPath("$[0].dueAt").value("2026-12-05T09:00:00Z"))
                .andExpect(jsonPath("$[1].id").value(later));
    }

    @Test
    void everyWriteIsAnnouncedOnTheBoardTopicWithoutTheDeadline() throws Exception {
        try (StompTestClient noras = StompTestClient.connect(port, users.bearer(nora))) {
            BlockingQueue<JsonNode> board = noras.subscribe("/topic/groups/" + id + "/tasks");

            String task = create(sara.getId());
            call(lee, "PATCH", task(task), "{\"title\":\"Edited\"}").andExpect(status().isOk());
            call(lee, "DELETE", task(task)).andExpect(status().isOk());

            for (String action : List.of("CREATED", "UPDATED", "DELETED")) {
                JsonNode frame = board.poll(5, TimeUnit.SECONDS);
                assertThat(frame).isNotNull();
                assertThat(frame.get("action").asString()).isEqualTo(action);
                assertThat(frame.get("id").asString()).isEqualTo(task);
                assertThat(frame.has("dueAt")).isFalse();
            }
        }
    }

    private String create(String assigneeId) throws Exception {
        return create(assigneeId, DUE);
    }

    private String create(String assigneeId, String due) throws Exception {
        return read(call(alex, "POST", tasks(), body("Task", assigneeId, due)).andExpect(status().isCreated()))
                .get("id").asString();
    }

    private static String body(String title, String assigneeId, String dueAt) {
        return "{\"title\":\"%s\",\"assigneeId\":%s,\"dueAt\":\"%s\"}"
                .formatted(title, assigneeId == null ? "null" : "\"" + assigneeId + "\"", dueAt);
    }

    private String tasks() {
        return "/api/groups/" + id + "/tasks";
    }

    private String task(String taskId) {
        return tasks() + "/" + taskId;
    }

    private static void expect400(ResultActions result, String field) throws Exception {
        result.andExpect(status().isBadRequest()).andExpect(jsonPath("$.field").value(field));
    }

    private Timestamp lastActive() {
        return jdbc.queryForObject("select last_active_at from groups where id = ?", Timestamp.class, id);
    }
}
