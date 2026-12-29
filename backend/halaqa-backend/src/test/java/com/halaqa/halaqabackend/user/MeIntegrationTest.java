package com.halaqa.halaqabackend.user;

import com.halaqa.halaqabackend.support.IntegrationTest;
import com.halaqa.halaqabackend.user.entity.User;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.test.web.servlet.ResultActions;

import java.util.UUID;

import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.startsWith;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

class MeIntegrationTest extends IntegrationTest {

    private static final byte[] PNG = {(byte) 0x89, 'P', 'N', 'G', 0x0D, 0x0A, 0x1A, 0x0A, 1, 2, 3};

    @Test
    void meReturnsTheFullUserShape() throws Exception {
        User alex = users.create("Alex Chen");

        mvc.perform(get("/api/me").header(HttpHeaders.AUTHORIZATION, users.bearer(alex)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.id").value(alex.getId()))
                .andExpect(jsonPath("$.initials").value("AC"))
                .andExpect(jsonPath("$.deleted").value(false))
                .andExpect(jsonPath("$.email").value(alex.getEmail()))
                .andExpect(jsonPath("$.hasPassword").value(true))
                .andExpect(jsonPath("$.pendingEmail").isEmpty())
                .andExpect(jsonPath("$.links").isArray());
    }

    @Test
    void meNeedsAToken() throws Exception {
        mvc.perform(get("/api/me")).andExpect(status().isUnauthorized());
    }

    @Test
    void patchMeMergesAndReportsTheBadField() throws Exception {
        User alex = users.create("Alex Chen");

        mvc.perform(patch("/api/me").header(HttpHeaders.AUTHORIZATION, users.bearer(alex))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"tagline\":\"CS senior\",\"goals\":[\"Master distributed systems\"]}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.tagline").value("CS senior"))
                .andExpect(jsonPath("$.goals[0]").value("Master distributed systems"))
                .andExpect(jsonPath("$.name").value("Alex Chen"));

        mvc.perform(patch("/api/me").header(HttpHeaders.AUTHORIZATION, users.bearer(alex))
                        .contentType(MediaType.APPLICATION_JSON).content("{\"email\":\"x@y.io\"}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.field").value("email"));
    }

    @Test
    void strangersProfileHidesPrivateFields() throws Exception {
        User alex = users.create("Alex Chen");
        User sara = users.create("Sara Haddad");

        mvc.perform(get("/api/users/" + sara.getId()).header(HttpHeaders.AUTHORIZATION, users.bearer(alex)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.name").value("Sara Haddad"))
                .andExpect(jsonPath("$.email").doesNotExist())
                .andExpect(jsonPath("$.hasPassword").doesNotExist())
                .andExpect(jsonPath("$.twoFactorEnabled").doesNotExist())
                .andExpect(jsonPath("$.pinnedGroupIds").doesNotExist())
                .andExpect(jsonPath("$.presence").value("OFFLINE"))
                .andExpect(jsonPath("$.connection.status").value("NONE"))
                .andExpect(jsonPath("$.connection.requestId").isEmpty());
    }

    @Test
    void connectedViewerSeesEmailAndPendingRequestShowsItsId() throws Exception {
        User alex = users.create("Alex Chen");
        User sara = users.create("Sara Haddad");
        User omar = users.create("Omar Farooq");
        String[] pair = alex.getId().compareTo(sara.getId()) < 0
                ? new String[]{alex.getId(), sara.getId()} : new String[]{sara.getId(), alex.getId()};
        jdbc.update("INSERT INTO connections (user_a_id, user_b_id) VALUES (?, ?)", pair[0], pair[1]);
        jdbc.update("INSERT INTO connection_requests (id, from_user_id, to_user_id) VALUES ('cr-x', ?, ?)", omar.getId(), alex.getId());

        mvc.perform(get("/api/users/" + sara.getId()).header(HttpHeaders.AUTHORIZATION, users.bearer(alex)))
                .andExpect(jsonPath("$.email").value(sara.getEmail()))
                .andExpect(jsonPath("$.connection.status").value("CONNECTED"));
        mvc.perform(get("/api/users/" + omar.getId()).header(HttpHeaders.AUTHORIZATION, users.bearer(alex)))
                .andExpect(jsonPath("$.connection.status").value("PENDING_IN"))
                .andExpect(jsonPath("$.connection.requestId").value("cr-x"));
    }

    @Test
    void unknownUserIs404() throws Exception {
        User alex = users.create("Alex Chen");

        mvc.perform(get("/api/users/nobody").header(HttpHeaders.AUTHORIZATION, users.bearer(alex)))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.field").isEmpty());
    }

    @Test
    void pinsReplaceAndReorder() throws Exception {
        User alex = users.create("Alex Chen");
        String a = group();
        String b = group();

        putPins(alex, "[\"" + a + "\",\"" + b + "\"]").andExpect(jsonPath("$.pinnedGroupIds[0]").value(a));
        putPins(alex, "[\"" + b + "\",\"" + a + "\"]")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.pinnedGroupIds[0]").value(b))
                .andExpect(jsonPath("$.pinnedGroupIds[1]").value(a));
        mvc.perform(get("/api/me").header(HttpHeaders.AUTHORIZATION, users.bearer(alex)))
                .andExpect(jsonPath("$.pinnedGroupIds[0]").value(b));
        putPins(alex, "[\"" + a + "\",\"" + b + "\",\"" + group() + "\"]")
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.field").value("groupIds"));
        putPins(alex, "[\"ghost\"]").andExpect(status().isNotFound());
    }

    @Test
    void avatarUploadServesAndRemoves() throws Exception {
        User alex = users.create("Alex Chen");

        MvcResult uploaded = mvc.perform(multipart("/api/me/avatar")
                        .file(new MockMultipartFile("file", "me.png", "image/png", PNG))
                        .header(HttpHeaders.AUTHORIZATION, users.bearer(alex)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.avatarUrl").value(startsWith("/api/avatars/")))
                .andReturn();
        String url = json.readTree(uploaded.getResponse().getContentAsString()).get("avatarUrl").stringValue();

        mvc.perform(get(url))
                .andExpect(status().isOk())
                .andExpect(content().contentType(MediaType.IMAGE_PNG))
                .andExpect(content().bytes(PNG))
                .andExpect(header().string(HttpHeaders.CACHE_CONTROL, containsString("immutable")));

        mvc.perform(delete("/api/me/avatar").header(HttpHeaders.AUTHORIZATION, users.bearer(alex)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.avatarUrl").isEmpty());
        mvc.perform(get(url)).andExpect(status().isNotFound());
    }

    @Test
    void avatarRefusesWrongTypeAndOversize() throws Exception {
        User alex = users.create("Alex Chen");

        mvc.perform(multipart("/api/me/avatar")
                        .file(new MockMultipartFile("file", "me.png", "image/png", "GIF89a....".getBytes()))
                        .header(HttpHeaders.AUTHORIZATION, users.bearer(alex)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.field").value("file"));

        byte[] big = new byte[(int) AvatarService.MAX_BYTES + 1];
        System.arraycopy(PNG, 0, big, 0, PNG.length);
        mvc.perform(multipart("/api/me/avatar")
                        .file(new MockMultipartFile("file", "big.png", "image/png", big))
                        .header(HttpHeaders.AUTHORIZATION, users.bearer(alex)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.message").value("Avatar must be under 2 MB."));
    }

    @Test
    void avatarNamesCannotWalkTheDisk() throws Exception {
        mvc.perform(get("/api/avatars/..%2F..%2Fetc%2Fpasswd")).andExpect(status().is4xxClientError());
        mvc.perform(get("/api/avatars/" + UUID.randomUUID() + ".png")).andExpect(status().isNotFound());
    }

    private ResultActions putPins(User user, String ids) throws Exception {
        return mvc.perform(put("/api/me/pins").header(HttpHeaders.AUTHORIZATION, users.bearer(user))
                .contentType(MediaType.APPLICATION_JSON).content("{\"groupIds\":" + ids + "}"));
    }

    private String group() {
        String id = UUID.randomUUID().toString();
        jdbc.update("""
                INSERT INTO groups (id, name, category, type, membership_type, max_members)
                VALUES (?, 'Algorithms', 'Computer Science', 'Study Group', 'Open to Join', 12)""", id);
        return id;
    }
}
