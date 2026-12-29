package com.halaqa.halaqabackend.file;

import com.halaqa.halaqabackend.group.GroupTestBase;
import com.halaqa.halaqabackend.storage.FileStorage;
import com.halaqa.halaqabackend.user.entity.User;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpHeaders;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.MockMultipartHttpServletRequestBuilder;

import java.nio.charset.StandardCharsets;
import java.sql.Timestamp;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.Callable;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.endsWith;
import static org.hamcrest.Matchers.startsWith;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

class FileIntegrationTest extends GroupTestBase {

    @Autowired
    private FileStorage storage;

    @Autowired
    private FileUrls urls;

    private final byte[] pdfBytes = "%PDF-1.4 notes".getBytes(StandardCharsets.UTF_8);

    @Test
    void ownerAddsToThePanelAndEveryMemberSeesIt() throws Exception {
        User alex = users.create("Alex Chen");
        User sara = users.create("Sara Haddad");
        String id = createGroup(alex, "Files", OPEN, 10);
        join(sara, id);
        Instant before = lastActive(id);

        String fileId = read(upload(alex, id, pdf("hw4_shortest_paths.pdf"), null)
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.groupId").value(id))
                .andExpect(jsonPath("$.name").value("hw4_shortest_paths.pdf"))
                .andExpect(jsonPath("$.sizeBytes").value(pdfBytes.length))
                .andExpect(jsonPath("$.contentType").value("application/pdf"))
                .andExpect(jsonPath("$.uploadedBy.id").value(alex.getId()))
                .andExpect(jsonPath("$.uploadedBy.initials").value("AC"))
                .andExpect(jsonPath("$.uploadedAt").value(endsWith("Z")))
                .andExpect(jsonPath("$.source").value("PANEL")))
                .get("id").asString();

        call(sara, "GET", "/api/groups/" + id + "/files")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(1))
                .andExpect(jsonPath("$[0].id").value(fileId))
                .andExpect(jsonPath("$[0].url").value(startsWith("/api/files/" + fileId + "?exp=")))
                .andExpect(jsonPath("$[0].url").value(containsString("&sig=")));
        assertThat(storage.exists(storagePath(fileId))).isTrue();
        assertThat(lastActive(id)).isAfter(before);
    }

    @Test
    void aLeaderManagesThePanelButAMemberOnlyAttachesToChat() throws Exception {
        User alex = users.create("Alex Chen");
        User lee = users.create("Lee Park");
        User sara = users.create("Sara Haddad");
        String id = createGroup(alex, "Roles and files", OPEN, 10);
        join(lee, id);
        join(sara, id);
        setRole(alex, id, lee, "LEADER");

        String leesFile = read(upload(lee, id, pdf("lee.pdf"), "PANEL").andExpect(status().isCreated())).get("id").asString();
        upload(sara, id, pdf("sara.pdf"), "PANEL").andExpect(status().isForbidden()).andExpect(jsonPath("$.field").isEmpty());
        upload(sara, id, pdf("sara.pdf"), null).andExpect(status().isForbidden());
        String chatFile = read(upload(sara, id, pdf("sara.pdf"), "CHAT")
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.source").value("CHAT"))).get("id").asString();

        call(sara, "GET", "/api/groups/" + id + "/files")
                .andExpect(jsonPath("$.length()").value(1)).andExpect(jsonPath("$[0].id").value(leesFile));
        call(sara, "GET", "/api/groups/" + id + "/files?source=CHAT")
                .andExpect(jsonPath("$.length()").value(1)).andExpect(jsonPath("$[0].id").value(chatFile));
        call(sara, "GET", "/api/groups/" + id + "/files?source=ALL")
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.field").value("source"));
    }

    @Test
    void outsidersGetNothing() throws Exception {
        User alex = users.create("Alex Chen");
        User omar = users.create("Omar Farooq");
        User sara = users.create("Sara Haddad");
        String id = createGroup(alex, "Closed files", REQUEST, 10);
        String fileId = read(upload(alex, id, pdf("secret.pdf"), null)).get("id").asString();
        requestJoin(sara, id);

        for (User outsider : List.of(omar, sara)) {
            call(outsider, "GET", "/api/groups/" + id + "/files").andExpect(status().isForbidden());
            upload(outsider, id, pdf("x.pdf"), "CHAT").andExpect(status().isForbidden());
            call(outsider, "DELETE", "/api/groups/" + id + "/files/" + fileId).andExpect(status().isForbidden());
            call(outsider, "GET", "/api/files/" + fileId).andExpect(status().isForbidden());
        }
        mvc.perform(get("/api/files/" + fileId)).andExpect(status().isUnauthorized());
        call(alex, "GET", "/api/groups/nope/files").andExpect(status().isNotFound()).andExpect(jsonPath("$.field").value("id"));
        call(alex, "GET", "/api/files/nope").andExpect(status().isNotFound()).andExpect(jsonPath("$.field").value("id"));
    }

    @Test
    void someoneWhoLeftLosesTheBytes() throws Exception {
        User alex = users.create("Alex Chen");
        User sara = users.create("Sara Haddad");
        String id = createGroup(alex, "Leaving", OPEN, 10);
        join(sara, id);
        String fileId = read(upload(alex, id, pdf("notes.pdf"), null)).get("id").asString();
        call(sara, "GET", "/api/files/" + fileId).andExpect(status().isOk());

        call(sara, "POST", "/api/groups/" + id + "/leave").andExpect(status().isOk());

        call(sara, "GET", "/api/files/" + fileId).andExpect(status().isForbidden());
    }

    @Test
    void bytesAreServedInlineWithTheStoredTypeNotTheClaimedOne() throws Exception {
        User alex = users.create("Alex Chen");
        String id = createGroup(alex, "Serving", OPEN, 10);
        byte[] sneaky = "<script>alert(1)</script>".getBytes(StandardCharsets.UTF_8);
        String txt = read(upload(alex, id, new MockMultipartFile("file", "readme.txt", "text/html", sneaky), null)
                .andExpect(jsonPath("$.contentType").value("text/plain"))).get("id").asString();
        String pdf = read(upload(alex, id, pdf("مذكرة 1.pdf"), null)).get("id").asString();

        call(alex, "GET", "/api/files/" + txt)
                .andExpect(status().isOk())
                .andExpect(header().string(HttpHeaders.CONTENT_TYPE, "text/plain;charset=UTF-8"))
                .andExpect(header().string("X-Content-Type-Options", "nosniff"))
                .andExpect(content().bytes(sneaky));
        call(alex, "GET", "/api/files/" + pdf)
                .andExpect(status().isOk())
                .andExpect(header().string(HttpHeaders.CONTENT_TYPE, "application/pdf"))
                .andExpect(header().string(HttpHeaders.CONTENT_LENGTH, String.valueOf(pdfBytes.length)))
                .andExpect(header().string(HttpHeaders.CONTENT_DISPOSITION, startsWith("inline;")))
                .andExpect(header().string(HttpHeaders.CONTENT_DISPOSITION,
                        containsString("filename*=UTF-8''%D9%85%D8%B0%D9%83%D8%B1%D8%A9%201.pdf")))
                .andExpect(content().bytes(pdfBytes));
    }

    @Test
    void typeAndSizeAreCheckedOnTheServer() throws Exception {
        User alex = users.create("Alex Chen");
        String id = createGroup(alex, "Checks", OPEN, 10);

        for (MockMultipartFile bad : List.of(
                new MockMultipartFile("file", "run.exe", "application/octet-stream", new byte[]{1}),
                new MockMultipartFile("file", "page.html", "text/html", new byte[]{1}),
                new MockMultipartFile("file", "logo.svg", "image/svg+xml", new byte[]{1}),
                new MockMultipartFile("file", "fake.png", "image/png", "not a png".getBytes(StandardCharsets.UTF_8)),
                new MockMultipartFile("file", "clip.mp4", "video/mp4", new byte[]{1}))) {
            upload(alex, id, bad, null)
                    .andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.field").value("file"))
                    .andExpect(jsonPath("$.message").value("That file type is not allowed"));
        }
        upload(alex, id, new MockMultipartFile("file", "big.pdf", "application/pdf", new byte[25 * 1024 * 1024 + 1]), null)
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.field").value("file"))
                .andExpect(jsonPath("$.message").value("File must be under 25 MB"));
        upload(alex, id, new MockMultipartFile("file", "empty.pdf", "application/pdf", new byte[0]), null)
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.field").value("file"));
        mvc.perform(multipart("/api/groups/" + id + "/files").param("source", "PANEL")
                        .header(HttpHeaders.AUTHORIZATION, users.bearer(alex)))
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.field").value("file"));
        assertThat(jdbc.queryForObject("select count(*) from files where group_id = ?", Long.class, id)).isZero();
    }

    @Test
    void anImageIsCheckedByItsBytesAndKeepsItsSize() throws Exception {
        User alex = users.create("Alex Chen");
        String id = createGroup(alex, "Images", OPEN, 10);
        byte[] png = FileTypesTest.encode("png", 160, 90);

        String fileId = read(upload(alex, id, new MockMultipartFile("file", "IMG_2041", "image/png", png), "CHAT")
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.contentType").value("image/png"))).get("id").asString();

        assertThat(jdbc.queryForMap("select width, height from files where id = ?", fileId))
                .containsEntry("width", 160).containsEntry("height", 90);
    }

    @Test
    void thePanelHoldsThirtyAndChatDoesNotCount() throws Exception {
        User alex = users.create("Alex Chen");
        String id = createGroup(alex, "Full panel", OPEN, 10);
        seedPanel(id, alex, 29);
        upload(alex, id, pdf("thirtieth.pdf"), null).andExpect(status().isCreated());

        upload(alex, id, pdf("thirty-first.pdf"), null)
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.field").value("file"))
                .andExpect(jsonPath("$.message").value("This group's Files panel is full — 30 of 30"));
        upload(alex, id, pdf("chat.pdf"), "CHAT").andExpect(status().isCreated());
    }

    @Test
    void theLastPanelSlotGoesToExactlyOneUpload() throws Exception {
        User alex = users.create("Alex Chen");
        String id = createGroup(alex, "Last slot", OPEN, 10);
        seedPanel(id, alex, 29);

        CountDownLatch start = new CountDownLatch(1);
        List<Future<Integer>> results = new ArrayList<>();
        try (ExecutorService pool = Executors.newFixedThreadPool(6)) {
            for (int i = 0; i < 6; i++) {
                String name = "race-" + i + ".pdf";
                Callable<Integer> attempt = () -> {
                    start.await();
                    return upload(alex, id, pdf(name), null).andReturn().getResponse().getStatus();
                };
                results.add(pool.submit(attempt));
            }
            start.countDown();
            List<Integer> statuses = new ArrayList<>();
            for (Future<Integer> result : results) {
                statuses.add(result.get());
            }
            assertThat(statuses).filteredOn(s -> s == 201).hasSize(1);
            assertThat(statuses).filteredOn(s -> s == 409).hasSize(5);
        }
        assertThat(jdbc.queryForObject("select count(*) from files where group_id = ? and source = 'PANEL'", Long.class, id))
                .isEqualTo(30);
    }

    @Test
    void deletingRemovesRowBytes() throws Exception {
        User alex = users.create("Alex Chen");
        User lee = users.create("Lee Park");
        User sara = users.create("Sara Haddad");
        String id = createGroup(alex, "Deleting", OPEN, 10);
        String other = createGroup(alex, "Elsewhere", OPEN, 10);
        join(lee, id);
        join(sara, id);
        setRole(alex, id, lee, "LEADER");
        String first = read(upload(alex, id, pdf("a.pdf"), null)).get("id").asString();
        String second = read(upload(alex, id, pdf("b.pdf"), null)).get("id").asString();
        String chat = read(upload(sara, id, pdf("c.pdf"), "CHAT")).get("id").asString();
        String elsewhere = read(upload(alex, other, pdf("d.pdf"), null)).get("id").asString();
        String firstPath = storagePath(first);

        call(sara, "DELETE", "/api/groups/" + id + "/files/" + first).andExpect(status().isForbidden());
        call(lee, "DELETE", "/api/groups/" + id + "/files/" + first)
                .andExpect(status().isOk()).andExpect(jsonPath("$.id").value(first));
        call(alex, "DELETE", "/api/groups/" + id + "/files/" + second).andExpect(status().isOk());
        call(alex, "DELETE", "/api/groups/" + id + "/files/" + chat)
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.field").value("id"));
        call(alex, "DELETE", "/api/groups/" + id + "/files/" + first)
                .andExpect(status().isNotFound()).andExpect(jsonPath("$.field").value("id"));
        call(alex, "DELETE", "/api/groups/" + id + "/files/" + elsewhere).andExpect(status().isNotFound());

        assertThat(jdbc.queryForObject("select count(*) from files where id = ?", Long.class, first)).isZero();
        assertThat(storage.exists(firstPath)).isFalse();
        assertThat(storage.exists(storagePath(chat))).isTrue();
    }

    @Test
    void deletingTheGroupClearsItsFolder() throws Exception {
        User alex = users.create("Alex Chen");
        String id = createGroup(alex, "Gone", OPEN, 10);
        String panel = storagePath(read(upload(alex, id, pdf("a.pdf"), null)).get("id").asString());
        String chat = storagePath(read(upload(alex, id, pdf("b.pdf"), "CHAT")).get("id").asString());

        call(alex, "DELETE", "/api/groups/" + id).andExpect(status().isOk());

        assertThat(storage.exists(panel)).isFalse();
        assertThat(storage.exists(chat)).isFalse();
    }

    @Test
    void theSignedUrlOpensWithoutATokenUntilItExpires() throws Exception {
        User alex = users.create("Alex Chen");
        String id = createGroup(alex, "Signed", OPEN, 10);
        var uploaded = read(upload(alex, id, pdf("notes.pdf"), null));
        String fileId = uploaded.get("id").asString();
        String other = read(upload(alex, id, pdf("other.pdf"), null)).get("id").asString();
        String url = uploaded.get("url").asString();
        String exp = url.replaceAll(".*[?&]exp=([^&]+).*", "$1");
        String sig = url.replaceAll(".*[?&]sig=([^&]+).*", "$1");

        mvc.perform(get(url))
                .andExpect(status().isOk())
                .andExpect(header().string(HttpHeaders.CONTENT_DISPOSITION, startsWith("inline;")))
                .andExpect(header().string("X-Content-Type-Options", "nosniff"))
                .andExpect(content().bytes(pdfBytes));

        String past = String.valueOf(Instant.now().minusSeconds(1).getEpochSecond());
        String tampered = (sig.charAt(5) == 'x' ? 'y' : 'x') + "";
        tampered = sig.substring(0, 5) + tampered + sig.substring(6);
        for (String bad : List.of(
                "/api/files/" + fileId + "?exp=" + past + "&sig=" + urls.sign(fileId, Long.parseLong(past)),
                "/api/files/" + fileId + "?exp=" + exp + "&sig=" + tampered,
                "/api/files/" + other + "?exp=" + exp + "&sig=" + sig,
                "/api/files/" + fileId + "?exp=" + (Long.parseLong(exp) + 3600) + "&sig=" + sig,
                "/api/files/" + fileId + "?sig=" + sig)) {
            mvc.perform(get(bad))
                    .andExpect(status().isForbidden())
                    .andExpect(jsonPath("$.field").isEmpty());
        }
        mvc.perform(get("/api/files/" + fileId)).andExpect(status().isUnauthorized());
        call(alex, "GET", "/api/files/" + fileId).andExpect(status().isOk()).andExpect(content().bytes(pdfBytes));
        call(alex, "GET", "/api/files/" + fileId + "?exp=" + exp + "&sig=" + tampered).andExpect(status().isOk());
    }

    @Test
    void aSignedUrlForAnUnknownIdIsStillA404() throws Exception {
        String exp = String.valueOf(Instant.now().plusSeconds(60).getEpochSecond());
        mvc.perform(get("/api/files/nope?exp=" + exp + "&sig=" + urls.sign("nope", Long.parseLong(exp))))
                .andExpect(status().isNotFound());
    }

    private ResultActions upload(User who, String groupId, MockMultipartFile file, String source) throws Exception {
        MockMultipartHttpServletRequestBuilder request = multipart("/api/groups/" + groupId + "/files").file(file);
        if (source != null) {
            request.param("source", source);
        }
        return mvc.perform(request.header(HttpHeaders.AUTHORIZATION, users.bearer(who)));
    }

    private MockMultipartFile pdf(String name) {
        return new MockMultipartFile("file", name, "application/pdf", pdfBytes);
    }

    private void seedPanel(String groupId, User uploader, int count) {
        for (int i = 0; i < count; i++) {
            jdbc.update("""
                    insert into files (id, group_id, name, size_bytes, content_type, storage_path, uploaded_by, source)
                    values (?, ?, ?, 1, 'application/pdf', 'files/seed', ?, 'PANEL')""",
                    UUID.randomUUID().toString(), groupId, "seed-" + i + ".pdf", uploader.getId());
        }
    }

    private String storagePath(String fileId) {
        return jdbc.queryForObject("select storage_path from files where id = ?", String.class, fileId);
    }


    private Instant lastActive(String groupId) {
        return jdbc.queryForObject("select last_active_at from groups where id = ?", Timestamp.class, groupId).toInstant();
    }
}
