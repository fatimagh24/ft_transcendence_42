package com.halaqa.halaqabackend.user;

import com.halaqa.halaqabackend.common.exception.BadRequestException;
import com.halaqa.halaqabackend.common.exception.NotFoundException;
import com.halaqa.halaqabackend.connection.ConnectionLookup;
import com.halaqa.halaqabackend.connection.dto.ConnectionState;
import com.halaqa.halaqabackend.connection.dto.ConnectionStatus;
import com.halaqa.halaqabackend.group.entity.Group;
import com.halaqa.halaqabackend.group.repository.GroupRepository;
import com.halaqa.halaqabackend.user.dto.UserProfileResponse;
import com.halaqa.halaqabackend.user.entity.Link;
import com.halaqa.halaqabackend.user.entity.Presence;
import com.halaqa.halaqabackend.user.entity.User;
import com.halaqa.halaqabackend.user.entity.UserPin;
import com.halaqa.halaqabackend.user.entity.UserSetting;
import com.halaqa.halaqabackend.user.repository.UserPinRepository;
import com.halaqa.halaqabackend.user.repository.UserRepository;
import com.halaqa.halaqabackend.user.repository.UserSettingRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.mockito.ArgumentCaptor;
import org.mockito.InOrder;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.mockito.junit.jupiter.MockitoSettings;
import org.mockito.quality.Strictness;
import tools.jackson.databind.json.JsonMapper;

import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.regex.Pattern;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.inOrder;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
@MockitoSettings(strictness = Strictness.LENIENT)
class ProfileServiceTest {

    private static final JsonMapper JSON = JsonMapper.builder().build();

    @Mock UserRepository users;
    @Mock UserSettingRepository settings;
    @Mock UserPinRepository pins;
    @Mock GroupRepository groups;
    @Mock UserViews views;
    @Mock PresenceService presence;
    @Mock ConnectionLookup connections;

    private ProfileService service;
    private User me;
    private User other;

    @BeforeEach
    void setUp() {
        service = new ProfileService(users, settings, pins, groups, views, presence, connections);
        me = user("u-me", "Alex Chen");
        other = user("u-other", "Sara Haddad");
        other.setPresence(Presence.INVISIBLE);
        when(users.findById("u-me")).thenReturn(Optional.of(me));
        when(users.findById("u-other")).thenReturn(Optional.of(other));
        when(presence.visible(other)).thenReturn(Presence.OFFLINE);
        when(settings.findById("u-other")).thenReturn(Optional.of(new UserSetting()));
        when(connections.between("u-me", "u-other")).thenReturn(ConnectionState.NONE);
    }

    @Test
    void strangerSeesNoEmailAndOfflineForInvisible() {
        UserProfileResponse profile = service.profile("u-me", "u-other");

        assertThat(profile.email()).isNull();
        assertThat(profile.presence()).isEqualTo(Presence.OFFLINE);
        assertThat(profile.connection()).isEqualTo(ConnectionState.NONE);
        assertThat(profile.tagline()).isEmpty();
    }

    @Test
    void connectionSeesEmail() {
        when(connections.between("u-me", "u-other")).thenReturn(ConnectionState.CONNECTED);

        assertThat(service.profile("u-me", "u-other").email()).isEqualTo(other.getEmail());
    }

    @Test
    void showEmailSettingShowsItToEveryone() {
        UserSetting showing = new UserSetting();
        showing.setShowEmail(true);
        when(settings.findById("u-other")).thenReturn(Optional.of(showing));

        assertThat(service.profile("u-me", "u-other").email()).isEqualTo(other.getEmail());
    }

    @Test
    void pendingRequestCarriesItsId() {
        when(connections.between("u-me", "u-other")).thenReturn(new ConnectionState(ConnectionStatus.PENDING_IN, "cr-4"));

        assertThat(service.profile("u-me", "u-other").connection().requestId()).isEqualTo("cr-4");
    }

    @Test
    void ownProfileShowsEmailRealPresenceAndNoConnection() {
        me.setPresence(Presence.DND);

        UserProfileResponse profile = service.profile("u-me", "u-me");

        assertThat(profile.email()).isEqualTo(me.getEmail());
        assertThat(profile.presence()).isEqualTo(Presence.DND);
        assertThat(profile.connection()).isEqualTo(ConnectionState.NONE);
        verify(connections, never()).between(any(), any());
    }

    @Test
    void deletedOrUnknownUserIs404() {
        other.setDeletedAt(Instant.now());

        assertThatThrownBy(() -> service.profile("u-me", "u-other")).isInstanceOf(NotFoundException.class);
        assertThatThrownBy(() -> service.profile("u-me", "nobody")).isInstanceOf(NotFoundException.class);
    }

    @Test
    void updateChangesOnlySentFieldsAndCleansLists() {
        me.setBio("old bio");

        service.update("u-me", JSON.readTree("""
                {"name":"  Alex C  ","tagline":"  CS senior  ","skills":[" Java ","","React"],
                 "links":[{"label":"GitHub","url":"https://github.com/alex"}]}"""));

        assertThat(me.getName()).isEqualTo("Alex C");
        assertThat(me.getTagline()).isEqualTo("CS senior");
        assertThat(me.getSkills()).containsExactly("Java", "React");
        assertThat(me.getLinks()).containsExactly(new Link("GitHub", "https://github.com/alex"));
        assertThat(me.getBio()).isEqualTo("old bio");
    }

    @Test
    void blankTextIsStoredAsNull() {
        me.setTagline("x");

        service.update("u-me", JSON.readTree("{\"tagline\":\"   \"}"));

        assertThat(me.getTagline()).isNull();
    }

    @ParameterizedTest
    @CsvSource(delimiter = '|', value = {
            "{\"name\":\"A\"}|name",
            "{\"tagline\":\"%81\"}|tagline",
            "{\"bio\":\"%501\"}|bio",
            "{\"major\":\"%61\"}|major",
            "{\"skills\":\"Java\"}|skills",
            "{\"skills\":[\"%31\"]}|skills",
            "{\"goals\":[\"a\",\"b\",\"c\",\"d\",\"e\",\"f\",\"g\",\"h\",\"i\",\"j\",\"k\"]}|goals",
            "{\"links\":[{\"label\":\"x\",\"url\":\"ftp://x\"}]}|links",
            "{\"links\":[{\"url\":\"https://x\"}]}|links",
            "{\"email\":\"a@x.io\"}|email",
            "{\"presence\":\"DND\"}|presence",
            "{\"avatarUrl\":\"/x\"}|avatarUrl"})
    void badFieldIsA400NamingIt(String template, String field) {
        // "%81" in a row means 81 characters
        String body = Pattern.compile("%(\\d+)").matcher(template).replaceAll(m -> "x".repeat(Integer.parseInt(m.group(1))));

        assertThatThrownBy(() -> service.update("u-me", JSON.readTree(body)))
                .isInstanceOf(BadRequestException.class)
                .hasFieldOrPropertyWithValue("field", field);
    }

    @Test
    void pinsAreReplacedInOrder() {
        Group a = group("g-a");
        Group b = group("g-b");
        when(groups.findById("g-a")).thenReturn(Optional.of(a));
        when(groups.findById("g-b")).thenReturn(Optional.of(b));
        when(pins.findGroupIds("u-me")).thenReturn(List.of("g-b", "g-a"));

        assertThat(service.setPins("u-me", List.of("g-b", "g-a"))).containsExactly("g-b", "g-a");

        ArgumentCaptor<UserPin> saved = ArgumentCaptor.forClass(UserPin.class);
        InOrder order = inOrder(pins);
        order.verify(pins).deleteAllForUser("u-me");
        order.verify(pins, times(2)).save(saved.capture());
        assertThat(saved.getAllValues()).extracting(p -> p.getId().getGroupId()).containsExactly("g-b", "g-a");
        assertThat(saved.getAllValues()).extracting(UserPin::getPosition).containsExactly((short) 0, (short) 1);
    }

    @Test
    void emptyListClearsPins() {
        service.setPins("u-me", List.of());

        verify(pins).deleteAllForUser("u-me");
        verify(pins, never()).save(any());
    }

    @Test
    void pinRulesAreEnforcedBeforeAnythingChanges() {
        assertThatThrownBy(() -> service.setPins("u-me", List.of("a", "b", "c"))).hasFieldOrPropertyWithValue("field", "groupIds");
        assertThatThrownBy(() -> service.setPins("u-me", List.of("a", "a"))).hasFieldOrPropertyWithValue("field", "groupIds");
        when(groups.findById("ghost")).thenReturn(Optional.empty());
        assertThatThrownBy(() -> service.setPins("u-me", List.of("ghost"))).isInstanceOf(NotFoundException.class);
        verify(pins, never()).deleteAllForUser(any());
    }

    private static User user(String id, String name) {
        User user = new User();
        user.setId(id);
        user.setName(name);
        user.setEmail(id + "@halaqa.test");
        return user;
    }

    private static Group group(String id) {
        Group group = new Group();
        group.setId(id);
        return group;
    }
}
