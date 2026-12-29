package com.halaqa.halaqabackend.group;

import org.springframework.test.web.servlet.request.MockMvcRequestBuilders;
import com.halaqa.halaqabackend.user.entity.User;
import org.junit.jupiter.api.Test;
import tools.jackson.databind.JsonNode;

import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

class GroupIntegrationTest extends GroupTestBase {

    @Test
    void groupDetailsReflectTheViewer() throws Exception {
        User owner = users.create("Alex Chen");
        User visitor = users.create("Sara Haddad");
        String url = "/api/groups/" + createGroup(owner, "Graphs", REQUEST, 10);
        call(owner, "GET", url).andExpect(status().isOk())
                .andExpect(jsonPath("$.membership.joined").value(true))
                .andExpect(jsonPath("$.membership.role").value("OWNER"));
        call(visitor, "GET", url).andExpect(status().isOk())
                .andExpect(jsonPath("$.membership.joined").value(false))
                .andExpect(jsonPath("$.membership.role").isEmpty())
                .andExpect(jsonPath("$.pendingRequests").value(0));
        call(owner, "GET", "/api/groups/missing").andExpect(status().isNotFound())
                .andExpect(jsonPath("$.field").value("id"));
        mvc.perform(MockMvcRequestBuilders.get(url))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void createMakesTheCreatorOwnerAndFillsDefaults() throws Exception {
        User alex = users.create("Alex Chen");

        createRaw(alex, """
                {"name":"  Algorithms study ","course":"cs401","category":"Computer Science","type":"Study Group",
                 "membershipType":"Request to Join","maxMembers":12,"description":"","tags":[],"cover":""}""")
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.name").value("Algorithms study"))
                .andExpect(jsonPath("$.course").value("CS401"))
                .andExpect(jsonPath("$.initials").value("CS"))
                .andExpect(jsonPath("$.members").value(1))
                .andExpect(jsonPath("$.membership.role").value("OWNER"))
                .andExpect(jsonPath("$.membership.joined").value(true))
                .andExpect(jsonPath("$.leader.name").value("Alex Chen"))
                .andExpect(jsonPath("$.tags[0]").value("Computer Science"))
                .andExpect(jsonPath("$.cover").value(GroupService.DEFAULT_COVER))
                .andExpect(jsonPath("$.accent").value("amber"))
                .andExpect(jsonPath("$.pendingRequests").value(0))
                .andExpect(jsonPath("$.pendingRequest").value(false))
                .andExpect(jsonPath("$.createdAt").isNotEmpty());
    }

    @Test
    void createValidatesEveryField() throws Exception {
        User alex = users.create("Alex Chen");
        String valid = "\"category\":\"Design\",\"type\":\"Community\",\"membershipType\":\"Open to Join\"";

        createRaw(alex, "{\"name\":\"ab\"," + valid + ",\"maxMembers\":5}")
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.field").value("name"));
        createRaw(alex, "{\"name\":\"Good name\",\"category\":\"Cooking\",\"type\":\"Community\","
                        + "\"membershipType\":\"Open to Join\",\"maxMembers\":5}")
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.field").value("category"));
        createRaw(alex, "{\"name\":\"Good name\",\"category\":\"Design\",\"type\":\"All Types\","
                        + "\"membershipType\":\"Open to Join\",\"maxMembers\":5}")
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.field").value("type"));
        createRaw(alex, "{\"name\":\"Good name\",\"category\":\"Design\",\"type\":\"Community\",\"maxMembers\":5}")
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.field").value("membershipType"));
        createRaw(alex, "{\"name\":\"Good name\"," + valid + ",\"maxMembers\":51}")
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.field").value("maxMembers"));
        createRaw(alex, "{\"name\":\"Good name\"," + valid + "}")
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.field").value("maxMembers"));
    }

    @Test
    void createRefusesANameTheCreatorAlreadyLeadsOnly() throws Exception {
        User alex = users.create("Alex Chen");
        User sara = users.create("Sara Haddad");
        String id = createGroup(alex, "CS401 Study", OPEN, 10);

        createRaw(alex, """
                {"name":"cs401 study","category":"Design","type":"Community","membershipType":"Open to Join","maxMembers":5}""")
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.field").value("name"))
                .andExpect(jsonPath("$.message").value("You already lead a group with this name"));

        join(sara, id);
        createGroup(sara, "CS401 Study", OPEN, 10);
    }

    @Test
    void myGroupsListsJoinedGroupsSorted() throws Exception {
        User alex = users.create("Alex Chen");
        User sara = users.create("Sara Haddad");
        String beta = createGroup(alex, "Beta group", OPEN, 10);
        String alpha = createGroup(alex, "Alpha group", OPEN, 10);
        join(sara, beta);
        String other = createGroup(sara, "Not mine", OPEN, 10);

        call(alex, "GET", "/api/me/groups?sort=name")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(2))
                .andExpect(jsonPath("$[0].id").value(alpha))
                .andExpect(jsonPath("$[1].id").value(beta));
        call(alex, "GET", "/api/me/groups?sort=members&dir=desc")
                .andExpect(jsonPath("$[0].id").value(beta))
                .andExpect(jsonPath("$[0].members").value(2));
        call(sara, "GET", "/api/me/groups")
                .andExpect(jsonPath("$.length()").value(2))
                .andExpect(jsonPath("$[0].id").value(other))
                .andExpect(jsonPath("$[1].membership.role").value("MEMBER"));
        call(alex, "GET", "/api/me/groups?sort=progress")
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.field").value("sort"));
    }

    @Test
    void exploreFiltersSearchesAndPages() throws Exception {
        User alex = users.create("Alex Chen");
        User sara = users.create("Sara Haddad");
        String token = "zq" + UUID.randomUUID().toString().substring(0, 8);
        String first = createGroup(alex, token + " one", OPEN, 10);
        String second = createGroup(alex, token + " two", REQUEST, 10);
        createGroup(alex, token + " three", REQUEST, 10);
        requestJoin(sara, second);

        call(sara, "GET", "/api/groups?search=" + token + "&sort=name&size=2")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.total").value(3))
                .andExpect(jsonPath("$.size").value(2))
                .andExpect(jsonPath("$.page").value(0))
                .andExpect(jsonPath("$.items.length()").value(2))
                .andExpect(jsonPath("$.items[0].id").value(first))
                .andExpect(jsonPath("$.items[0].membership.joined").value(false))
                .andExpect(jsonPath("$.items[0].membership.role").isEmpty());
        call(sara, "GET", "/api/groups?search=" + token + "&sort=name&size=2&page=9")
                .andExpect(jsonPath("$.page").value(1))
                .andExpect(jsonPath("$.items.length()").value(1))
                .andExpect(jsonPath("$.items[0].id").value(second))
                .andExpect(jsonPath("$.items[0].pendingRequest").value(true))
                .andExpect(jsonPath("$.items[0].pendingRequests").value(0));
        call(sara, "GET", "/api/groups?search=" + token.toUpperCase() + "&access=Open to Join")
                .andExpect(jsonPath("$.total").value(1))
                .andExpect(jsonPath("$.items[0].id").value(first));
        call(alex, "GET", "/api/groups?search=" + token + "&access=Request to Join&sort=newest&dir=asc")
                .andExpect(jsonPath("$.items[0].id").value(second))
                .andExpect(jsonPath("$.items[0].pendingRequests").value(1));
        call(alex, "GET", "/api/groups?search=" + token + "&category=Design").andExpect(jsonPath("$.total").value(0));
        call(alex, "GET", "/api/groups?access=All Access")
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.field").value("access"));
        call(alex, "GET", "/api/groups?search=%25").andExpect(status().isOk());
    }

    @Test
    void ownerAndLeadersEditButOnlyTheOwnerChangesAccess() throws Exception {
        User alex = users.create("Alex Chen");
        User lee = users.create("Lee Park");
        User sara = users.create("Sara Haddad");
        String id = createGroup(alex, "Edit me", OPEN, 10);
        join(lee, id);
        join(sara, id);
        setRole(alex, id, lee, "LEADER");

        call(lee, "PATCH", "/api/groups/" + id, "{\"description\":\"New words\",\"tags\":[\"dp\",\" dp \"]}")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.description").value("New words"))
                .andExpect(jsonPath("$.tags.length()").value(1))
                .andExpect(jsonPath("$.name").value("Edit me"))
                .andExpect(jsonPath("$.stillPending").value(0));
        call(lee, "PATCH", "/api/groups/" + id, "{\"membershipType\":\"Request to Join\"}")
                .andExpect(status().isForbidden()).andExpect(jsonPath("$.field").value("membershipType"));
        call(lee, "PATCH", "/api/groups/" + id, "{\"membershipType\":\"Open to Join\"}").andExpect(status().isOk());
        call(sara, "PATCH", "/api/groups/" + id, "{\"description\":\"x\"}").andExpect(status().isForbidden());
        call(alex, "PATCH", "/api/groups/" + id, "{\"maxMembers\":2}")
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.field").value("maxMembers"));
        call(alex, "PATCH", "/api/groups/" + id, "{\"maxMembers\":\"4\"}")
                .andExpect(status().isOk()).andExpect(jsonPath("$.maxMembers").value(4));
        call(alex, "PATCH", "/api/groups/" + id, "{\"leader\":\"x\"}")
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.field").value("leader"));
        call(alex, "PATCH", "/api/groups/" + id, "{\"name\":\"Renamed\",\"maxMembers\":1}")
                .andExpect(status().isBadRequest());
        call(alex, "GET", "/api/me/groups").andExpect(jsonPath("$[0].name").value("Edit me"));
        call(alex, "PATCH", "/api/groups/missing", "{}").andExpect(status().isNotFound());
    }

    @Test
    void openingAGroupAdmitsWaitingRequestsOldestFirstUntilFull() throws Exception {
        User alex = users.create("Alex Chen");
        User a = users.create("First Asker");
        User b = users.create("Second Asker");
        User c = users.create("Third Asker");
        String id = createGroup(alex, "Opening up", REQUEST, 3);
        requestJoin(a, id);
        requestJoin(b, id);
        requestJoin(c, id);

        JsonNode result = read(call(alex, "PATCH", "/api/groups/" + id, "{\"membershipType\":\"Open to Join\"}")
                .andExpect(status().isOk()));

        assertThat(result.get("admitted")).hasSize(2);
        assertThat(result.get("admitted").get(0).get("user").get("id").asString()).isEqualTo(a.getId());
        assertThat(result.get("admitted").get(1).get("user").get("id").asString()).isEqualTo(b.getId());
        assertThat(result.get("stillPending").asLong()).isEqualTo(1);
        assertThat(result.get("members").asLong()).isEqualTo(3);
        assertThat(result.get("pendingRequests").asLong()).isEqualTo(1);
        assertThat(systemMessages(id, "First Asker joined the group")).isEqualTo(1);
    }

    @Test
    void onlyTheOwnerDeletes() throws Exception {
        User alex = users.create("Alex Chen");
        User lee = users.create("Lee Park");
        String id = createGroup(alex, "Doomed", OPEN, 10);
        join(lee, id);
        setRole(alex, id, lee, "LEADER");

        call(lee, "DELETE", "/api/groups/" + id).andExpect(status().isForbidden());
        call(alex, "DELETE", "/api/groups/" + id).andExpect(status().isOk()).andExpect(jsonPath("$.id").value(id));
        assertThat(jdbc.queryForObject("select count(*) from groups where id = ?", Long.class, id)).isZero();
        assertThat(jdbc.queryForObject("select count(*) from group_members where group_id = ?", Long.class, id)).isZero();
        call(alex, "DELETE", "/api/groups/" + id).andExpect(status().isNotFound());
    }

    @Test
    void transferHandsOverOwnership() throws Exception {
        User alex = users.create("Alex Chen");
        User sara = users.create("Sara Haddad");
        User out = users.create("Out Sider");
        String id = createGroup(alex, "Hand over", OPEN, 10);
        join(sara, id);

        call(sara, "POST", "/api/groups/" + id + "/transfer-ownership", "{\"userId\":\"" + alex.getId() + "\"}")
                .andExpect(status().isForbidden());
        call(alex, "POST", "/api/groups/" + id + "/transfer-ownership", "{\"userId\":\"" + out.getId() + "\"}")
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.field").value("userId"));
        call(alex, "POST", "/api/groups/" + id + "/transfer-ownership", "{\"userId\":\"" + sara.getId() + "\"}")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.from.role").value("LEADER"))
                .andExpect(jsonPath("$.to.role").value("OWNER"))
                .andExpect(jsonPath("$.to.user.id").value(sara.getId()));

        call(alex, "GET", "/api/me/groups")
                .andExpect(jsonPath("$[0].membership.role").value("LEADER"))
                .andExpect(jsonPath("$[0].leader.id").value(sara.getId()));
        assertThat(systemMessages(id, "Sara Haddad is now the owner")).isEqualTo(1);
    }

    @Test
    void joinOpensOnlyOpenGroupsWithASeat() throws Exception {
        User alex = users.create("Alex Chen");
        User sara = users.create("Sara Haddad");
        User late = users.create("Late Comer");
        String open = createGroup(alex, "Two seats", OPEN, 2);
        String closed = createGroup(alex, "Ask first", REQUEST, 10);

        call(sara, "POST", "/api/groups/" + open + "/join")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.membership.role").value("MEMBER"))
                .andExpect(jsonPath("$.members").value(2));
        call(sara, "POST", "/api/groups/" + open + "/join").andExpect(status().isOk());
        call(late, "POST", "/api/groups/" + open + "/join")
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.field").value("capacity"))
                .andExpect(jsonPath("$.message").value("This group is full — 2 of 2 seats taken."));
        call(late, "POST", "/api/groups/" + closed + "/join")
                .andExpect(status().isConflict()).andExpect(jsonPath("$.field").value("membershipType"));
        call(late, "POST", "/api/groups/nope/join").andExpect(status().isNotFound());
        assertThat(systemMessages(open, "Sara Haddad joined the group")).isEqualTo(1);
    }

    @Test
    void leaveRules() throws Exception {
        User alex = users.create("Alex Chen");
        User sara = users.create("Sara Haddad");
        String id = createGroup(alex, "Leaving", OPEN, 10);
        join(sara, id);

        call(alex, "POST", "/api/groups/" + id + "/leave")
                .andExpect(status().isConflict()).andExpect(jsonPath("$.field").value("role"));
        call(sara, "POST", "/api/groups/" + id + "/leave")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.id").value(id))
                .andExpect(jsonPath("$.deleted").value(false))
                .andExpect(jsonPath("$.promoted").isEmpty());
        assertThat(systemMessages(id, "Sara Haddad left the group")).isEqualTo(1);
        call(sara, "POST", "/api/groups/" + id + "/leave").andExpect(status().isForbidden());

        call(alex, "POST", "/api/groups/" + id + "/leave")
                .andExpect(status().isOk()).andExpect(jsonPath("$.deleted").value(true));
        assertThat(jdbc.queryForObject("select count(*) from groups where id = ?", Long.class, id)).isZero();
    }

    @Test
    void workspaceRoutesAreForMembersOnly() throws Exception {
        User alex = users.create("Alex Chen");
        User sara = users.create("Sara Haddad");
        String id = createGroup(alex, "Private room", REQUEST, 10);
        requestJoin(sara, id);

        call(sara, "GET", "/api/groups/" + id + "/members")
                .andExpect(status().isForbidden()).andExpect(jsonPath("$.field").isEmpty());
        call(sara, "GET", "/api/groups/unknown/members").andExpect(status().isNotFound());
    }
}
