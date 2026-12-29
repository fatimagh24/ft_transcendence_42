package com.halaqa.halaqabackend.notification;

import com.halaqa.halaqabackend.user.entity.User;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;

import java.time.Instant;
import java.time.temporal.ChronoUnit;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

class TaskDueRemindersIntegrationTest extends NotificationTestBase {

    @Autowired
    private TaskDueReminders reminders;

    @Test
    void remindsTheAssigneeOnceWhenADayAway() throws Exception {
        User lina = users.create("Lina Saleh");
        User sara = users.create("Sara Haddad");
        String groupId = createGroup(lina, "Graphs", OPEN, 10);
        join(sara, groupId);
        String soon = create(lina, groupId, "Literature review", sara, in(2));
        create(lina, groupId, "Final report", sara, in(72));

        reminders.run();
        reminders.run();

        assertThat(typed(sara, "TASK_DUE")).containsExactly("\"Literature review\" is due within 24 hours");
        assertThat(typed(lina, "TASK_DUE")).isEmpty();

        // A new deadline earns a new reminder.
        call(lina, "PATCH", "/api/groups/" + groupId + "/tasks/" + soon, "{\"dueAt\":\"" + in(5) + "\"}")
                .andExpect(status().isOk());
        reminders.run();
        assertThat(typed(sara, "TASK_DUE")).hasSize(2);
    }

    @Test
    void anEveryoneTaskRemindsEveryMember() throws Exception {
        User lina = users.create("Lina Saleh");
        User sara = users.create("Sara Haddad");
        String groupId = createGroup(lina, "Graphs", OPEN, 10);
        join(sara, groupId);
        create(lina, groupId, "Read chapter 24", null, in(10));

        reminders.run();

        assertThat(typed(sara, "TASK_DUE")).containsExactly("\"Read chapter 24\" is due within 24 hours");
        assertThat(typed(lina, "TASK_DUE")).containsExactly("\"Read chapter 24\" is due within 24 hours");
    }

    @Test
    void aFinishedTaskIsNotReminded() throws Exception {
        User lina = users.create("Lina Saleh");
        String groupId = createGroup(lina, "Graphs", OPEN, 10);
        String id = create(lina, groupId, "Done early", lina, in(3));
        call(lina, "PATCH", "/api/groups/" + groupId + "/tasks/" + id, "{\"status\":\"DONE\"}").andExpect(status().isOk());

        reminders.run();

        assertThat(typed(lina, "TASK_DUE")).isEmpty();
    }

    private static String in(int hours) {
        return Instant.now().plus(hours, ChronoUnit.HOURS).truncatedTo(ChronoUnit.SECONDS).toString();
    }

    private String create(User leader, String groupId, String title, User assignee, String due) throws Exception {
        String body = "{\"title\":\"%s\",\"assigneeId\":%s,\"dueAt\":\"%s\"}".formatted(title,
                assignee == null ? "null" : "\"" + assignee.getId() + "\"", due);
        return read(call(leader, "POST", "/api/groups/" + groupId + "/tasks", body).andExpect(status().isCreated()))
                .get("id").asString();
    }
}
