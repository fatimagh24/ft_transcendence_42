package com.halaqa.halaqabackend.group;

import com.halaqa.halaqabackend.support.IntegrationTest;
import com.halaqa.halaqabackend.user.entity.User;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.ResultActions;
import tools.jackson.databind.JsonNode;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

public abstract class GroupTestBase extends IntegrationTest {

    protected static final String OPEN = "Open to Join";
    protected static final String REQUEST = "Request to Join";

    protected String createGroup(User owner, String name, String membershipType, int maxMembers) throws Exception {
        String body = createRaw(owner, """
                {"name":"%s","category":"Computer Science","type":"Study Group",
                 "membershipType":"%s","maxMembers":%d}""".formatted(name, membershipType, maxMembers))
                .andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString();
        return json.readTree(body).get("id").asString();
    }

    protected ResultActions createRaw(User owner, String body) throws Exception {
        return mvc.perform(post("/api/groups").header(HttpHeaders.AUTHORIZATION, users.bearer(owner))
                .contentType(MediaType.APPLICATION_JSON).content(body));
    }

    protected ResultActions call(User who, String method, String path) throws Exception {
        return call(who, method, path, null);
    }

    protected ResultActions call(User who, String method, String path, String body) throws Exception {
        var request = switch (method) {
            case "GET" -> get(path);
            case "POST" -> post(path);
            case "PATCH" -> patch(path);
            case "DELETE" -> delete(path);
            default -> throw new IllegalArgumentException(method);
        };
        request.header(HttpHeaders.AUTHORIZATION, users.bearer(who));
        if (body != null) {
            request.contentType(MediaType.APPLICATION_JSON).content(body);
        }
        return mvc.perform(request);
    }

    protected void join(User who, String groupId) throws Exception {
        call(who, "POST", "/api/groups/" + groupId + "/join").andExpect(status().isOk());
    }

    protected String requestJoin(User who, String groupId) throws Exception {
        String body = call(who, "POST", "/api/groups/" + groupId + "/join-requests")
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();
        return json.readTree(body).get("id").asString();
    }

    protected void setRole(User owner, String groupId, User target, String role) throws Exception {
        call(owner, "PATCH", "/api/groups/" + groupId + "/members/" + target.getId(), "{\"role\":\"" + role + "\"}")
                .andExpect(status().isOk());
    }

    protected JsonNode read(ResultActions result) throws Exception {
        return json.readTree(result.andReturn().getResponse().getContentAsString());
    }

    protected long systemMessages(String groupId, String text) {
        return jdbc.queryForObject("select count(*) from messages where group_id = ? and type = 'system' and content = ?",
                Long.class, groupId, text);
    }
}
