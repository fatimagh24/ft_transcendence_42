package com.halaqa.halaqabackend.notification;

import com.halaqa.halaqabackend.user.entity.User;
import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

class GroupNotificationsIntegrationTest extends NotificationTestBase {

    @Test
    void joiningTellsEveryOtherMember() throws Exception {
        User lina = users.create("Lina Saleh");
        User omar = users.create("Omar Farooq");
        User sara = users.create("Sara Haddad");
        String id = createGroup(lina, "Graphs", OPEN, 10);
        join(omar, id);
        join(sara, id);

        assertThat(typed(lina, "MEMBER_JOINED")).containsExactly("Omar Farooq joined Graphs", "Sara Haddad joined Graphs");
        assertThat(typed(omar, "MEMBER_JOINED")).containsExactly("Sara Haddad joined Graphs");
        assertThat(typed(sara, "MEMBER_JOINED")).isEmpty();
        assertThat(target(lina, "Sara Haddad joined Graphs")).isEqualTo("GROUP:" + id);
    }

    @Test
    void leavingRespectsGroupActivityPreferences() throws Exception {
        User owner = users.create("Lina Saleh");
        User muted = users.create("Omar Farooq");
        User member = users.create("Sara Haddad");
        String id = createGroup(owner, "Graphs", OPEN, 10);
        join(muted, id);
        join(member, id);
        jdbc.update("update user_settings set group_activity_in_app = false where user_id = ?", muted.getId());
        call(member, "POST", "/api/groups/" + id + "/leave").andExpect(status().isOk());
        assertThat(typed(owner, "MEMBER_LEFT")).containsExactly("Sara Haddad left Graphs");
        assertThat(typed(muted, "MEMBER_LEFT")).isEmpty();
        assertThat(typed(member, "MEMBER_LEFT")).isEmpty();
    }

    @Test
    void removalIsAlwaysDelivered() throws Exception {
        User lina = users.create("Lina Saleh");
        User omar = users.create("Omar Farooq");
        String id = createGroup(lina, "Graphs", OPEN, 10);
        join(omar, id);
        jdbc.update("update user_settings set group_activity_in_app = false where user_id = ?", omar.getId());

        call(lina, "DELETE", "/api/groups/" + id + "/members/" + omar.getId()).andExpect(status().isOk());

        assertThat(typed(omar, "MEMBER_REMOVED")).containsExactly("You were removed from Graphs");
    }

    @Test
    void roleChangesAndOwnershipTransfer() throws Exception {
        User lina = users.create("Lina Saleh");
        User omar = users.create("Omar Farooq");
        String id = createGroup(lina, "Graphs", OPEN, 10);
        join(omar, id);
        setRole(lina, id, omar, "LEADER");
        setRole(lina, id, omar, "MEMBER");
        jdbc.update("update user_settings set group_activity_in_app = false where user_id = ?", omar.getId());
        setRole(lina, id, omar, "LEADER");

        call(lina, "POST", "/api/groups/" + id + "/transfer-ownership", "{\"userId\":\"" + omar.getId() + "\"}")
                .andExpect(status().isOk());

        assertThat(typed(omar, "ROLE_CHANGED")).containsExactly(
                "Lina Saleh made you a leader in Graphs",
                "Lina Saleh changed your role to member in Graphs",
                "Lina Saleh made you the owner of Graphs");
        assertThat(typed(lina, "ROLE_CHANGED")).isEmpty();
    }

    @Test
    void onlyNotableEditsAreAnnounced() throws Exception {
        User lina = users.create("Lina Saleh");
        User omar = users.create("Omar Farooq");
        String id = createGroup(lina, "Graphs", OPEN, 10);
        join(omar, id);

        call(lina, "PATCH", "/api/groups/" + id, "{\"tags\":[\"bfs\"]}").andExpect(status().isOk());
        call(lina, "PATCH", "/api/groups/" + id, "{\"name\":\"Graphs\"}").andExpect(status().isOk());
        assertThat(typed(omar, "GROUP_UPDATED")).isEmpty();

        call(lina, "PATCH", "/api/groups/" + id, "{\"description\":\"Weekly problem sets\"}").andExpect(status().isOk());
        assertThat(typed(omar, "GROUP_UPDATED")).containsExactly("Lina Saleh updated Graphs");
        assertThat(typed(lina, "GROUP_UPDATED")).isEmpty();
    }

    @Test
    void deletionReachesFormerMembersAndOutlivesTheGroup() throws Exception {
        User lina = users.create("Lina Saleh");
        User omar = users.create("Omar Farooq");
        String id = createGroup(lina, "Graphs", OPEN, 10);
        join(omar, id);

        call(lina, "DELETE", "/api/groups/" + id).andExpect(status().isOk());

        assertThat(typed(omar, "GROUP_DELETED")).containsExactly("Graphs was deleted");
        assertThat(typed(lina, "GROUP_DELETED")).isEmpty();
        call(omar, "GET", "/api/me/notifications")
                .andExpect(org.springframework.test.web.servlet.result.MockMvcResultMatchers
                        .jsonPath("$[?(@.type == 'GROUP_DELETED')].groupName").value("Graphs"));
    }

    @Test
    void joinRequestsGoToLeadersAndDecisionsToTheRequester() throws Exception {
        User lina = users.create("Lina Saleh");
        User david = users.create("David Kim");
        User omar = users.create("Omar Farooq");
        User sara = users.create("Sara Haddad");
        User member = users.create("Maya Nasser");
        String id = createGroup(lina, "Graphs", REQUEST, 10);
        String davidRid = requestJoin(david, id);
        call(lina, "POST", "/api/groups/" + id + "/join-requests/" + davidRid + "/approve").andExpect(status().isOk());
        setRole(lina, id, david, "LEADER");
        String mayaRid = requestJoin(member, id);
        call(lina, "POST", "/api/groups/" + id + "/join-requests/" + mayaRid + "/approve").andExpect(status().isOk());

        String omarRid = requestJoin(omar, id);
        requestJoin(sara, id);
        assertThat(typed(david, "JOIN_REQUEST")).contains("Omar Farooq asked to join Graphs", "Sara Haddad asked to join Graphs");
        assertThat(typed(lina, "JOIN_REQUEST")).contains("Omar Farooq asked to join Graphs");
        assertThat(typed(member, "JOIN_REQUEST")).doesNotContain("Omar Farooq asked to join Graphs");
        assertThat(target(david, "Omar Farooq asked to join Graphs")).isEqualTo("REQUESTS:" + id);

        call(david, "POST", "/api/groups/" + id + "/join-requests/" + omarRid + "/reject").andExpect(status().isOk());
        assertThat(typed(omar, "JOIN_REQUEST")).containsExactly("Your request to join Graphs was declined");

        call(lina, "PATCH", "/api/groups/" + id, "{\"membershipType\":\"Open to Join\"}").andExpect(status().isOk());
        assertThat(typed(sara, "JOIN_REQUEST")).containsExactly("A seat opened: you are now in Graphs");
        assertThat(typed(david, "JOIN_REQUEST")).containsExactly("Your request to join Graphs was approved",
                "Maya Nasser asked to join Graphs", "Omar Farooq asked to join Graphs", "Sara Haddad asked to join Graphs");
    }
}
