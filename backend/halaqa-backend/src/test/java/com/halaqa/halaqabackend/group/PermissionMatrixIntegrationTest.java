package com.halaqa.halaqabackend.group;

import com.halaqa.halaqabackend.user.entity.User;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpHeaders;
import org.springframework.mock.web.MockMultipartFile;

import java.util.List;
import java.util.stream.Stream;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

// Every leader-only and owner-only route, called by each role that must be refused (§2.3, §5.3, §5.4, §6.2, §9).
class PermissionMatrixIntegrationTest extends GroupTestBase {

    private record Call(String method, String path, String body) {
    }

    private User owner;
    private User leader;
    private User member;
    private User outsider;
    private String groupId;
    private String taskId;
    private String requestId;

    @BeforeEach
    void group() throws Exception {
        owner = users.create("Matrix Owner");
        leader = users.create("Matrix Leader");
        member = users.create("Matrix Member");
        outsider = users.create("Matrix Outsider");
        groupId = createGroup(owner, "Matrix Group", REQUEST, 10);
        for (User u : List.of(leader, member)) {
            String rid = requestJoin(u, groupId);
            call(owner, "POST", "/api/groups/" + groupId + "/join-requests/" + rid + "/approve").andExpect(status().isOk());
        }
        setRole(owner, groupId, leader, "LEADER");
        requestId = requestJoin(outsider, groupId);
        taskId = read(call(owner, "POST", "/api/groups/" + groupId + "/tasks",
                "{\"title\":\"Matrix task\",\"assigneeId\":\"" + member.getId() + "\",\"dueAt\":\"2030-01-01T10:00:00Z\"}")
                .andExpect(status().isCreated())).get("id").asString();
    }

    private List<Call> leaderRoutes() {
        String g = "/api/groups/" + groupId;
        return List.of(
                new Call("PATCH", g, "{\"description\":\"changed\"}"),
                new Call("GET", g + "/join-requests", null),
                new Call("POST", g + "/join-requests/" + requestId + "/approve", null),
                new Call("POST", g + "/join-requests/" + requestId + "/reject", null),
                new Call("DELETE", g + "/members/" + member.getId(), null),
                new Call("POST", g + "/tasks", "{\"title\":\"x\",\"assigneeId\":\"" + member.getId() + "\",\"dueAt\":\"2030-01-01T10:00:00Z\"}"),
                new Call("PATCH", g + "/tasks/" + taskId, "{\"title\":\"renamed\"}"),
                new Call("PATCH", g + "/tasks/" + taskId, "{\"dueAt\":\"2031-01-01T10:00:00Z\"}"),
                new Call("PATCH", g + "/tasks/" + taskId, "{\"assigneeId\":\"" + leader.getId() + "\"}"),
                new Call("DELETE", g + "/tasks/" + taskId, null),
                new Call("DELETE", g + "/files/00000000-0000-0000-0000-000000000000", null));
    }

    private List<Call> ownerRoutes() {
        String g = "/api/groups/" + groupId;
        return List.of(
                new Call("DELETE", g, null),
                new Call("POST", g + "/transfer-ownership", "{\"userId\":\"" + member.getId() + "\"}"),
                new Call("PATCH", g, "{\"membershipType\":\"Open to Join\"}"),
                new Call("PATCH", g + "/members/" + member.getId(), "{\"role\":\"LEADER\"}"),
                new Call("PATCH", g + "/members/" + leader.getId(), "{\"role\":\"MEMBER\"}"),
                new Call("DELETE", g + "/members/" + leader.getId(), null));
    }

    private List<Call> memberRoutes() {
        String g = "/api/groups/" + groupId;
        return List.of(
                new Call("GET", g + "/members", null),
                new Call("GET", g + "/messages", null),
                new Call("GET", g + "/tasks", null),
                new Call("GET", g + "/files", null));
    }

    @Test
    void memberIsRefusedEveryLeaderAndOwnerRoute() throws Exception {
        for (Call c : concat(leaderRoutes(), ownerRoutes())) {
            expect403(member, c);
        }
        expectPanelUpload403(member);
    }

    @Test
    void outsiderIsRefusedEveryGroupRoute() throws Exception {
        for (Call c : concat(concat(leaderRoutes(), ownerRoutes()), memberRoutes())) {
            expect403(outsider, c);
        }
        expectPanelUpload403(outsider);
    }

    @Test
    void leaderIsRefusedEveryOwnerRoute() throws Exception {
        for (Call c : ownerRoutes()) {
            expect403(leader, c);
        }
        call(leader, "PATCH", "/api/groups/" + groupId, "{\"membershipType\":\"Open to Join\"}")
                .andExpect(jsonPath("$.field").value("membershipType"));
    }

    @Test
    void theOwnerCannotBeRemovedOrDemoted() throws Exception {
        String ownerPath = "/api/groups/" + groupId + "/members/" + owner.getId();
        for (User who : List.of(owner, leader)) {
            call(who, "DELETE", ownerPath).andExpect(status().isForbidden()).andExpect(jsonPath("$.field").value("role"));
            call(who, "PATCH", ownerPath, "{\"role\":\"MEMBER\"}").andExpect(status().isForbidden())
                    .andExpect(jsonPath("$.field").value("role"));
        }
        call(owner, "PATCH", "/api/groups/" + groupId + "/members/" + member.getId(), "{\"role\":\"OWNER\"}")
                .andExpect(status().isForbidden()).andExpect(jsonPath("$.field").value("role"));
        assertThat(jdbc.queryForObject("SELECT role FROM group_members WHERE group_id = ? AND user_id = ?",
                String.class, groupId, owner.getId())).isEqualTo("OWNER");
    }

    @Test
    void onlyTheAssigneeFinishesATask() throws Exception {
        String path = "/api/groups/" + groupId + "/tasks/" + taskId;
        for (User who : List.of(owner, leader, outsider)) {
            call(who, "PATCH", path, "{\"status\":\"DONE\"}").andExpect(status().isForbidden());
        }
        call(member, "PATCH", path, "{\"status\":\"DONE\"}").andExpect(status().isOk());
        call(member, "PATCH", path, "{\"title\":\"mine now\"}").andExpect(status().isForbidden());
    }

    private void expect403(User who, Call c) throws Exception {
        int status = call(who, c.method(), c.path(), c.body()).andReturn().getResponse().getStatus();
        assertThat(status).as("%s %s as %s", c.method(), c.path(), who.getName()).isEqualTo(403);
    }

    private void expectPanelUpload403(User who) throws Exception {
        MockMultipartFile file = new MockMultipartFile("file", "notes.txt", "text/plain", "notes".getBytes());
        int status = mvc.perform(multipart("/api/groups/" + groupId + "/files").file(file).param("source", "PANEL")
                        .header(HttpHeaders.AUTHORIZATION, users.bearer(who)))
                .andReturn().getResponse().getStatus();
        assertThat(status).as("PANEL upload as %s", who.getName()).isEqualTo(403);
    }

    private static <T> List<T> concat(List<T> a, List<T> b) {
        return Stream.concat(a.stream(), b.stream()).toList();
    }
}
