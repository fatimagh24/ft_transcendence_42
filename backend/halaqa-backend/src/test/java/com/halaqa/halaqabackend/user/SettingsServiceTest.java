package com.halaqa.halaqabackend.user;

import com.halaqa.halaqabackend.auth.repository.TwoFactorRepository;
import com.halaqa.halaqabackend.common.exception.BadRequestException;
import com.halaqa.halaqabackend.user.dto.SettingsResponse;
import com.halaqa.halaqabackend.user.entity.MessagesMode;
import com.halaqa.halaqabackend.user.entity.PauseDuration;
import com.halaqa.halaqabackend.user.entity.Presence;
import com.halaqa.halaqabackend.user.entity.Theme;
import com.halaqa.halaqabackend.user.entity.User;
import com.halaqa.halaqabackend.user.entity.UserSetting;
import com.halaqa.halaqabackend.user.repository.UserSettingRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.mockito.junit.jupiter.MockitoSettings;
import org.mockito.quality.Strictness;
import org.springframework.context.ApplicationEventPublisher;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

import java.time.Instant;
import java.time.LocalTime;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
@MockitoSettings(strictness = Strictness.LENIENT)
class SettingsServiceTest {

    private static final JsonMapper JSON = JsonMapper.builder().build();

    @Mock ProfileService profiles;
    @Mock UserSettingRepository settingsRepo;
    @Mock TwoFactorRepository twoFactor;
    @Mock ApplicationEventPublisher events;

    private SettingsService service;
    private User user;
    private UserSetting settings;

    @BeforeEach
    void setUp() {
        service = new SettingsService(profiles, settingsRepo, twoFactor, events);
        user = new User();
        user.setId("u-1");
        settings = new UserSetting();
        when(profiles.current("u-1")).thenReturn(user);
        when(settingsRepo.findById("u-1")).thenReturn(Optional.of(settings));
    }

    @Test
    void defaultsMatchTheContract() {
        SettingsResponse s = service.get("u-1");

        assertThat(s.theme()).isEqualTo(Theme.LIGHT);
        assertThat(s.messagesMode()).isEqualTo(MessagesMode.MENTIONS);
        assertThat(s.taskUpdatesEmail()).isFalse();
        assertThat(s.pauseDuration()).isEqualTo(PauseDuration.MINUTES_30);
        assertThat(s.pauseCustom()).isEqualTo("01:00");
        assertThat(s.quietHoursStart()).isEqualTo("22:00");
        assertThat(s.quietHoursEnd()).isEqualTo("07:00");
        assertThat(s.timeZone()).isEqualTo("UTC");
        assertThat(s.presence()).isEqualTo(Presence.ONLINE);
        assertThat(s.twoFactorEnabled()).isFalse();
    }

    @Test
    void onlySentKeysChange() {
        settings.setTaskDueEmail(true);

        SettingsResponse s = service.update("u-1", body("{\"theme\":\"dark\",\"messages_email\":false,\"quietHoursStart\":\"23:30\"}"));

        assertThat(s.theme()).isEqualTo(Theme.DARK);
        assertThat(s.messagesEmail()).isFalse();
        assertThat(settings.getQuietHoursStart()).isEqualTo(LocalTime.of(23, 30));
        assertThat(s.taskDueEmail()).isTrue();
    }

    @Test
    void presenceIsStoredOnTheUserAndAnnounced() {
        service.update("u-1", body("{\"presence\":\"INVISIBLE\"}"));

        assertThat(user.getPresence()).isEqualTo(Presence.INVISIBLE);
        verify(events).publishEvent(new SettingsService.PresenceChanged("u-1"));
    }

    @Test
    void unchangedPresenceIsNotAnnounced() {
        service.update("u-1", body("{\"presence\":\"ONLINE\"}"));

        verify(events, never()).publishEvent(any(Object.class));
    }

    @Test
    void pauseUntilAcceptsInstantOrNull() {
        service.update("u-1", body("{\"pauseUntil\":\"2026-09-14T10:30:00Z\"}"));
        assertThat(settings.getPauseUntil()).isEqualTo(Instant.parse("2026-09-14T10:30:00Z"));

        service.update("u-1", body("{\"pauseUntil\":null}"));
        assertThat(settings.getPauseUntil()).isNull();
    }

    @Test
    void timeZoneTakesARegionName() {
        service.update("u-1", body("{\"timeZone\":\"Asia/Amman\"}"));
        assertThat(settings.getTimeZone()).isEqualTo("Asia/Amman");
    }

    @ParameterizedTest
    @CsvSource(delimiter = '|', value = {
            "{\"timeZone\":\"Mars/Olympus\"}|timeZone",
            "{\"timeZone\":\"+02:00\"}|timeZone",
            "{\"timeZone\":3}|timeZone",
            "{\"twoFactorEnabled\":true}|twoFactorEnabled",
            "{\"discoverable\":true}|discoverable",
            "{\"groupInvites_inApp\":true}|groupInvites_inApp",
            "{\"theme\":\"blue\"}|theme",
            "{\"timeFormat\":\"12H\"}|timeFormat",
            "{\"messagesMode\":\"some\"}|messagesMode",
            "{\"pauseDuration\":\"2h\"}|pauseDuration",
            "{\"pauseCustom\":\"24:00\"}|pauseCustom",
            "{\"pauseCustom\":\"9:00\"}|pauseCustom",
            "{\"quietHoursEnd\":\"07:60\"}|quietHoursEnd",
            "{\"presence\":\"OFFLINE\"}|presence",
            "{\"showEmail\":\"yes\"}|showEmail",
            "{\"pauseUntil\":\"tomorrow\"}|pauseUntil"})
    void badKeyOrValueIsA400NamingTheKey(String json, String field) {
        assertThatThrownBy(() -> service.update("u-1", body(json)))
                .isInstanceOf(BadRequestException.class)
                .hasFieldOrPropertyWithValue("field", field);
    }

    @Test
    void bodyMustBeAnObject() {
        assertThatThrownBy(() -> service.update("u-1", body("[]"))).isInstanceOf(BadRequestException.class);
    }

    @Test
    void missingRowIsCreatedWithDefaults() {
        when(settingsRepo.findById("u-1")).thenReturn(Optional.empty());
        when(settingsRepo.save(any())).thenAnswer(invocation -> invocation.getArgument(0));

        assertThat(service.get("u-1").timeFormat().label()).isEqualTo("12h");
    }

    private static JsonNode body(String json) {
        return JSON.readTree(json);
    }
}
