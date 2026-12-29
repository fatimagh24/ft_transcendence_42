package com.halaqa.halaqabackend.seed;

import com.halaqa.halaqabackend.support.IntegrationTest;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.TestPropertySource;
import tools.jackson.databind.JsonNode;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

// Its own context (and database): the seed runs at startup because the profile and the password are set.
@ActiveProfiles("demo")
@TestPropertySource(properties = "halaqa.seed-password=" + DemoSeedIntegrationTest.PASSWORD)
class DemoSeedIntegrationTest extends IntegrationTest {

    static final String PASSWORD = "Demo-pass1!";

    @Autowired
    private DemoSeed seed;

    @Test
    void theDemoAccountSeesTheMockupsData() throws Exception {
        String bearer = "Bearer " + json.readTree(mvc.perform(post("/api/auth/login").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"email\":\"alex@halaqa.edu\",\"password\":\"" + PASSWORD + "\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.user.name").value("Alex Chen"))
                .andReturn().getResponse().getContentAsString()).get("token").asString();

        mvc.perform(get("/api/me/groups").header(HttpHeaders.AUTHORIZATION, bearer))
                .andExpect(jsonPath("$.length()").value(6));
        mvc.perform(get("/api/me/connections").header(HttpHeaders.AUTHORIZATION, bearer))
                .andExpect(jsonPath("$.length()").value(4));
        mvc.perform(get("/api/me/connections/requests").header(HttpHeaders.AUTHORIZATION, bearer))
                .andExpect(jsonPath("$.incoming.length()").value(2))
                .andExpect(jsonPath("$.outgoing.length()").value(1));
        mvc.perform(get("/api/me/notifications").header(HttpHeaders.AUTHORIZATION, bearer))
                .andExpect(jsonPath("$[0].type").value("MENTION"))
                .andExpect(jsonPath("$[0].actor.name").value("David Kim"));

        String algo = jdbc.queryForObject("SELECT id FROM groups WHERE name = 'Algorithms study group'", String.class);
        JsonNode messages = json.readTree(mvc.perform(get("/api/groups/" + algo + "/messages").header(HttpHeaders.AUTHORIZATION, bearer))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString());
        assertThat(messages.toString()).contains("Bellman-Ford vs Dijkstra benchmark notes").contains("Deleted account");
        mvc.perform(get("/api/groups/" + algo + "/join-requests").header(HttpHeaders.AUTHORIZATION, bearer))
                .andExpect(status().isOk());

        String panelFile = jdbc.queryForObject("SELECT id FROM files WHERE source = 'PANEL' AND group_id = ?", String.class, algo);
        String pdf = mvc.perform(get("/api/files/" + panelFile).header(HttpHeaders.AUTHORIZATION, bearer))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
        assertThat(pdf).startsWith("%PDF-1.4").contains("CLRS_ch24_notes.pdf");

        mvc.perform(post("/api/auth/login").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"email\":\"omar@halaqa.edu\",\"password\":\"" + PASSWORD + "\"}"))
                .andExpect(status().isOk());
    }

    @Test
    void runningAgainChangesNothing() throws Exception {
        int users = jdbc.queryForObject("SELECT count(*) FROM users", Integer.class);
        int groups = jdbc.queryForObject("SELECT count(*) FROM groups", Integer.class);
        jdbc.update("UPDATE users SET email = 'former-alex@example.com' WHERE email = 'alex@halaqa.edu'");
        try {
            seed.run(null);
        } finally {
            jdbc.update("UPDATE users SET email = 'alex@halaqa.edu' WHERE email = 'former-alex@example.com'");
        }
        assertThat(jdbc.queryForObject("SELECT count(*) FROM users", Integer.class)).isEqualTo(users);
        assertThat(jdbc.queryForObject("SELECT count(*) FROM groups", Integer.class)).isEqualTo(groups);
    }
}
