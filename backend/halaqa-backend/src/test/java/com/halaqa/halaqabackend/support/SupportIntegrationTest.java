package com.halaqa.halaqabackend.support;

import com.halaqa.halaqabackend.mail.MailService;
import com.halaqa.halaqabackend.user.entity.User;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.http.HttpHeaders;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.MockMultipartHttpServletRequestBuilder;

import java.util.HashSet;
import java.util.List;
import java.util.Set;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.matchesPattern;
import static org.mockito.ArgumentMatchers.contains;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.verify;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

class SupportIntegrationTest extends IntegrationTest {

    @Test
    void reportIsStoredWithScreenshotsAndMailedToTheTeam() throws Exception {
        User maya = users.create("Maya Report");
        MockMultipartFile shot = new MockMultipartFile("attachments", "board.png", "image/png", TestImages.png(4, 4));

        String body = submit(maya, "Bug", "  The board does not refresh.  ", shot)
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.ticketId").value(matchesPattern("HLQ-[A-Z0-9]{6}")))
                .andExpect(jsonPath("$.category").value("Bug"))
                .andExpect(jsonPath("$.message").value("The board does not refresh."))
                .andExpect(jsonPath("$.attachmentNames[0]").value("board.png"))
                .andExpect(jsonPath("$.createdAt").isNotEmpty())
                .andReturn().getResponse().getContentAsString();
        String ticket = json.readTree(body).get("ticketId").asString();

        assertThat(jdbc.queryForObject("SELECT count(*) FROM support_attachments a JOIN support_requests r "
                + "ON r.id = a.request_id WHERE r.ticket_code = ?", Integer.class, ticket)).isEqualTo(1);
        @SuppressWarnings("unchecked")
        ArgumentCaptor<List<MailService.Attachment>> files = ArgumentCaptor.forClass(List.class);
        verify(mail).send(eq("no-reply@halaqa.test"), eq(maya.getEmail()), contains(ticket),
                contains("The board does not refresh."), files.capture());
        assertThat(files.getValue()).extracting(MailService.Attachment::name).containsExactly("board.png");
    }

    @Test
    void ticketIdsAreUnique() throws Exception {
        User sam = users.create("Sam Twice");
        Set<String> tickets = new HashSet<>();
        for (int i = 0; i < 3; i++) {
            String body = submit(sam, "Account", "Report " + i).andExpect(status().isCreated())
                    .andReturn().getResponse().getContentAsString();
            tickets.add(json.readTree(body).get("ticketId").asString());
        }
        assertThat(tickets).hasSize(3);
    }

    @Test
    void invalidReportsAreRefusedByField() throws Exception {
        User lea = users.create("Lea Invalid");
        submit(lea, "Feature", "x").andExpect(status().isBadRequest()).andExpect(jsonPath("$.field").value("category"));
        submit(lea, "Bug", "   ").andExpect(status().isBadRequest()).andExpect(jsonPath("$.field").value("message"));
        submit(lea, "Bug", "y".repeat(501)).andExpect(status().isBadRequest()).andExpect(jsonPath("$.field").value("message"));

        MockMultipartFile fake = new MockMultipartFile("attachments", "x.png", "image/png", "not an image".getBytes());
        submit(lea, "Bug", "bad file", fake).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.field").value("attachments"));

        MockMultipartFile[] six = new MockMultipartFile[6];
        for (int i = 0; i < 6; i++) {
            six[i] = new MockMultipartFile("attachments", i + ".png", "image/png", TestImages.png(2, 2));
        }
        submit(lea, "Bug", "too many", six).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.field").value("attachments"));
        assertThat(jdbc.queryForObject("SELECT count(*) FROM support_requests WHERE user_id = ?", Integer.class,
                lea.getId())).isZero();
    }

    @Test
    void signInIsRequired() throws Exception {
        mvc.perform(multipart("/api/support").param("category", "Bug").param("message", "hi"))
                .andExpect(status().isUnauthorized());
    }

    private ResultActions submit(User user, String category, String message, MockMultipartFile... files) throws Exception {
        MockMultipartHttpServletRequestBuilder request = multipart("/api/support");
        for (MockMultipartFile file : files) {
            request.file(file);
        }
        return mvc.perform(request.param("category", category).param("message", message)
                .header(HttpHeaders.AUTHORIZATION, users.bearer(user)));
    }
}
