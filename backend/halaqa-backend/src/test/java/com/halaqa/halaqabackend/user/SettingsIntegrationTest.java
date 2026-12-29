package com.halaqa.halaqabackend.user;

import com.halaqa.halaqabackend.support.IntegrationTest;
import com.halaqa.halaqabackend.user.entity.User;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

class SettingsIntegrationTest extends IntegrationTest {

    @Test
    void servesExactlyTheContractKeys() throws Exception {
        User alex = users.create("Alex Chen");

        mvc.perform(get("/api/me/settings").header(HttpHeaders.AUTHORIZATION, users.bearer(alex)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(27))
                .andExpect(jsonPath("$.theme").value("light"))
                .andExpect(jsonPath("$.timeFormat").value("12h"))
                .andExpect(jsonPath("$.messagesMode").value("mentions"))
                .andExpect(jsonPath("$.messages_inApp").value(true))
                .andExpect(jsonPath("$.taskUpdates_email").value(false))
                .andExpect(jsonPath("$.groupActivity_email").value(false))
                .andExpect(jsonPath("$.pauseUntil").isEmpty())
                .andExpect(jsonPath("$.pauseDuration").value("30m"))
                .andExpect(jsonPath("$.pauseCustom").value("01:00"))
                .andExpect(jsonPath("$.quietHoursStart").value("22:00"))
                .andExpect(jsonPath("$.quietHoursEnd").value("07:00"))
                .andExpect(jsonPath("$.timeZone").value("UTC"))
                .andExpect(jsonPath("$.presence").value("ONLINE"))
                .andExpect(jsonPath("$.showEmail").value(false))
                .andExpect(jsonPath("$.twoFactorEnabled").value(false))
                .andExpect(jsonPath("$.groupInvites_inApp").doesNotExist())
                .andExpect(jsonPath("$.discoverable").doesNotExist());
    }

    @Test
    void patchMergesOnlyTheSentKeysAndPersists() throws Exception {
        User alex = users.create("Alex Chen");

        mvc.perform(patch("/api/me/settings").header(HttpHeaders.AUTHORIZATION, users.bearer(alex))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"timeFormat\":\"24h\",\"presence\":\"DND\",\"pauseUntil\":\"2026-09-14T10:30:00Z\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.timeFormat").value("24h"))
                .andExpect(jsonPath("$.pauseUntil").value("2026-09-14T10:30:00Z"))
                .andExpect(jsonPath("$.theme").value("light"));

        mvc.perform(get("/api/me").header(HttpHeaders.AUTHORIZATION, users.bearer(alex)))
                .andExpect(jsonPath("$.presence").value("DND"));
    }

    @Test
    void twoFactorEnabledIsReadOnly() throws Exception {
        User alex = users.create("Alex Chen");

        mvc.perform(patch("/api/me/settings").header(HttpHeaders.AUTHORIZATION, users.bearer(alex))
                        .contentType(MediaType.APPLICATION_JSON).content("{\"twoFactorEnabled\":true}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.field").value("twoFactorEnabled"));
    }

    @Test
    void aFailedPatchChangesNothing() throws Exception {
        User alex = users.create("Alex Chen");

        mvc.perform(patch("/api/me/settings").header(HttpHeaders.AUTHORIZATION, users.bearer(alex))
                        .contentType(MediaType.APPLICATION_JSON).content("{\"theme\":\"dark\",\"pauseCustom\":\"25:00\"}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.field").value("pauseCustom"));

        mvc.perform(get("/api/me/settings").header(HttpHeaders.AUTHORIZATION, users.bearer(alex)))
                .andExpect(jsonPath("$.theme").value("light"));
    }
}
