package com.halaqa.halaqabackend.notification;

import com.halaqa.halaqabackend.user.entity.User;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import java.time.Instant;
import java.time.temporal.ChronoUnit;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

class TaskNotificationsIntegrationTest extends NotificationTestBase {

    private static final String DUE = Instant.now().plus(10, ChronoUnit.DAYS).truncatedTo(ChronoUnit.SECONDS).toString();

    private User lina;
    private User david;
    private User sara;
    private User omar;
    private String groupId;

    @BeforeEach
    void group() throws Exception {
        lina = users.create("Lina Saleh");
        david = users.create("David Kim");
        sara = users.create("Sara Haddad");
        omar = users.create("Omar Farooq");
        groupId = createGroup(lina, "Graphs", OPEN, 10);
        join(david, groupId);
        join(sara, groupId);
        join(omar, groupId);
        setRole(lina, groupId, david, "LEADER");
    }

    @Test
    void assignedOnCreateAndOnMove() throws Exception {
        String id = create("Literature review", sara);
        assertThat(typed(sara, "TASK_ASSIGNED")).containsExactly("Lina Saleh assigned you \"Literature review\"");
        assertThat(target(sara, "Lina Saleh assigned you \"Literature review\"")).isEqualTo("WORKSPACE:" + groupId);

        patch(lina, id, "{\"assigneeId\":\"" + omar.getId() + "\"}");
        assertThat(typed(omar, "TASK_ASSIGNED")).containsExactly("Lina Saleh assigned you \"Literature review\"");
        assertThat(typed(omar, "TASK_UPDATED")).isEmpty();
    }

    @Test
    void everyoneTaskNotifiesOtherMembers() throws Exception {
        create("Read chapter 24", null);
        String title = "Lina Saleh added \"Read chapter 24\" for everyone";
        assertThat(typed(sara, "TASK_ASSIGNED")).containsExactly(title);
        assertThat(typed(omar, "TASK_ASSIGNED")).containsExactly(title);
        assertThat(typed(lina, "TASK_ASSIGNED")).isEmpty();
    }

    @Test
    void finishedGoesToOwnerAndLeaders() throws Exception {
        String id = create("Literature review", sara);
        patch(sara, id, "{\"status\":\"DONE\"}");

        assertThat(typed(lina, "TASK_UPDATED")).containsExactly("Sara Haddad finished \"Literature review\"");
        assertThat(typed(david, "TASK_UPDATED")).containsExactly("Sara Haddad finished \"Literature review\"");
        assertThat(typed(omar, "TASK_UPDATED")).isEmpty();
        assertThat(typed(sara, "TASK_UPDATED")).isEmpty();
    }

    @Test
    void editsGoToTheAssigneeAndOwnReopensToNobody() throws Exception {
        String id = create("Literature review", sara);
        patch(david, id, "{\"title\":\"Literature review v2\"}");
        patch(sara, id, "{\"status\":\"DONE\"}");
        // §6.2: only the assignee reopens their task, and nobody is told about their own action.
        patch(sara, id, "{\"status\":\"IN_PROGRESS\"}");

        assertThat(typed(sara, "TASK_UPDATED")).containsExactly("David Kim edited \"Literature review v2\"");
    }

    @Test
    void deletionNotifiesTheAssigneeOrEveryone() throws Exception {
        String own = create("Draft", sara);
        String everyone = create("Review", null);
        for (String id : java.util.List.of(own, everyone)) {
            call(lina, "DELETE", "/api/groups/" + groupId + "/tasks/" + id).andExpect(status().isOk());
        }
        assertThat(typed(sara, "TASK_DELETED")).containsExactly("Lina Saleh deleted \"Draft\"", "Lina Saleh deleted \"Review\"");
        assertThat(typed(omar, "TASK_DELETED")).containsExactly("Lina Saleh deleted \"Review\"");
        assertThat(typed(lina, "TASK_DELETED")).isEmpty();
    }

    private String create(String title, User assignee) throws Exception {
        String body = "{\"title\":\"%s\",\"assigneeId\":%s,\"dueAt\":\"%s\"}".formatted(title,
                assignee == null ? "null" : "\"" + assignee.getId() + "\"", DUE);
        return read(call(lina, "POST", "/api/groups/" + groupId + "/tasks", body).andExpect(status().isCreated()))
                .get("id").asString();
    }

    private void patch(User who, String taskId, String body) throws Exception {
        call(who, "PATCH", "/api/groups/" + groupId + "/tasks/" + taskId, body).andExpect(status().isOk());
    }
}
