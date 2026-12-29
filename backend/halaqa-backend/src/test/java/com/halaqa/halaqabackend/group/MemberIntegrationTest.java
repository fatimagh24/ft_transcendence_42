package com.halaqa.halaqabackend.group;

import com.halaqa.halaqabackend.user.entity.User;
import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

class MemberIntegrationTest extends GroupTestBase {

    @Test
    void rosterRowsCarryRolePresenceAndConnection() throws Exception {
        User alex = users.create("Alex Chen");
        User sara = users.create("Sara Haddad");
        String id = createGroup(alex, "Roster", OPEN, 10);
        join(sara, id);

        call(sara, "GET", "/api/groups/" + id + "/members")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(2))
                .andExpect(jsonPath("$[0].user.id").value(alex.getId()))
                .andExpect(jsonPath("$[0].user.initials").value("AC"))
                .andExpect(jsonPath("$[0].role").value("OWNER"))
                .andExpect(jsonPath("$[0].joined").isNotEmpty())
                .andExpect(jsonPath("$[0].presence").value("OFFLINE"))
                .andExpect(jsonPath("$[0].connection.status").value("NONE"))
                .andExpect(jsonPath("$[0].connection.requestId").isEmpty())
                .andExpect(jsonPath("$[1].role").value("MEMBER"));
    }

    @Test
    void ownerPromotesAndDemotesButNeverThroughOwner() throws Exception {
        User alex = users.create("Alex Chen");
        User lee = users.create("Lee Park");
        User sara = users.create("Sara Haddad");
        String id = createGroup(alex, "Roles", OPEN, 10);
        join(lee, id);
        join(sara, id);
        String lees = "/api/groups/" + id + "/members/" + lee.getId();

        call(alex, "PATCH", lees, "{\"role\":\"LEADER\"}")
                .andExpect(status().isOk()).andExpect(jsonPath("$.role").value("LEADER"));
        call(lee, "PATCH", "/api/groups/" + id + "/members/" + sara.getId(), "{\"role\":\"LEADER\"}")
                .andExpect(status().isForbidden()).andExpect(jsonPath("$.field").value("role"));
        call(lee, "PATCH", "/api/groups/" + id + "/members/" + alex.getId(), "{\"role\":\"MEMBER\"}")
                .andExpect(status().isForbidden()).andExpect(jsonPath("$.field").value("role"));
        call(alex, "PATCH", "/api/groups/" + id + "/members/" + alex.getId(), "{\"role\":\"MEMBER\"}")
                .andExpect(status().isForbidden()).andExpect(jsonPath("$.field").value("role"));
        call(alex, "PATCH", lees, "{\"role\":\"OWNER\"}")
                .andExpect(status().isForbidden()).andExpect(jsonPath("$.field").value("role"));
        call(alex, "PATCH", lees, "{\"role\":\"BOSS\"}")
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.field").value("role"));
        call(alex, "PATCH", "/api/groups/" + id + "/members/nobody", "{\"role\":\"LEADER\"}")
                .andExpect(status().isNotFound());
        call(alex, "PATCH", lees, "{\"role\":\"MEMBER\"}")
                .andExpect(status().isOk()).andExpect(jsonPath("$.role").value("MEMBER"));
    }

    @Test
    void removalFollowsTheMatrix() throws Exception {
        User alex = users.create("Alex Chen");
        User lee = users.create("Lee Park");
        User kim = users.create("Kim Lee");
        User sara = users.create("Sara Haddad");
        User omar = users.create("Omar Farooq");
        String id = createGroup(alex, "Kicks", OPEN, 10);
        for (User u : new User[]{lee, kim, sara, omar}) {
            join(u, id);
        }
        setRole(alex, id, lee, "LEADER");
        setRole(alex, id, kim, "LEADER");
        String base = "/api/groups/" + id + "/members/";

        call(sara, "DELETE", base + omar.getId()).andExpect(status().isForbidden());
        call(lee, "DELETE", base + alex.getId())
                .andExpect(status().isForbidden()).andExpect(jsonPath("$.field").value("role"));
        call(lee, "DELETE", base + kim.getId())
                .andExpect(status().isForbidden()).andExpect(jsonPath("$.field").value("role"));
        call(lee, "DELETE", base + omar.getId())
                .andExpect(status().isOk()).andExpect(jsonPath("$.id").value(omar.getId()));
        call(alex, "DELETE", base + kim.getId()).andExpect(status().isOk());
        call(alex, "DELETE", base + kim.getId()).andExpect(status().isNotFound());

        assertThat(systemMessages(id, "Omar Farooq was removed from the group")).isEqualTo(1);
        call(omar, "GET", "/api/groups/" + id + "/members").andExpect(status().isForbidden());
        call(alex, "GET", "/api/groups/" + id + "/members").andExpect(jsonPath("$.length()").value(3));
    }
}
