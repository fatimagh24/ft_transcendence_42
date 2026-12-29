package com.halaqa.halaqabackend.file;

import com.halaqa.halaqabackend.common.exception.ApiException;
import com.halaqa.halaqabackend.file.entity.File;
import com.halaqa.halaqabackend.file.entity.FileSource;
import com.halaqa.halaqabackend.file.repository.FileRepository;
import com.halaqa.halaqabackend.group.GroupAccess;
import com.halaqa.halaqabackend.group.entity.Group;
import com.halaqa.halaqabackend.group.entity.GroupMember;
import com.halaqa.halaqabackend.group.entity.GroupMemberId;
import com.halaqa.halaqabackend.group.entity.GroupRole;
import com.halaqa.halaqabackend.group.repository.GroupMemberRepository;
import com.halaqa.halaqabackend.group.repository.GroupRepository;
import com.halaqa.halaqabackend.storage.FileStorage;
import com.halaqa.halaqabackend.user.entity.User;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.http.HttpStatus;
import org.springframework.mock.web.MockMultipartFile;

import java.time.Clock;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class FileServiceTest {

    private static final String GROUP = "g-1";
    private static final String USER = "u-1";

    @Mock
    private FileRepository files;
    @Mock
    private GroupRepository groups;
    @Mock
    private GroupMemberRepository members;
    @Mock
    private FileStorage storage;
    @Mock
    private FileUrls urls;
    @Mock
    private ApplicationEventPublisher events;

    private FileService service;
    private final Group group = new Group();
    private final MockMultipartFile pdf = new MockMultipartFile("file", "notes.pdf", "application/pdf", new byte[]{1, 2, 3});

    @BeforeEach
    void setUp() {
        service = new FileService(files, new GroupAccess(groups, members), storage, urls, events, Clock.systemUTC());
        group.setId(GROUP);
    }

    @Test
    void aMemberCannotAddToThePanelAndNothingIsWritten() {
        role(GroupRole.MEMBER, true);

        assertThatThrownBy(() -> service.upload(USER, GROUP, pdf, null))
                .isInstanceOfSatisfying(ApiException.class, e -> assertThat(e.getStatus()).isEqualTo(HttpStatus.FORBIDDEN));
        verify(files, never()).saveAndFlush(any());
        verifyNoInteractions(storage, events);
    }

    @Test
    void theThirtyFirstPanelFileIsAConflictAndNothingIsWritten() {
        role(GroupRole.LEADER, true);
        when(files.countForGroup(GROUP, FileSource.PANEL)).thenReturn(30L);

        assertThatThrownBy(() -> service.upload(USER, GROUP, pdf, "PANEL"))
                .isInstanceOfSatisfying(ApiException.class, e -> {
                    assertThat(e.getStatus()).isEqualTo(HttpStatus.CONFLICT);
                    assertThat(e.getField()).isEqualTo("file");
                    assertThat(e.getMessage()).isEqualTo("This group's Files panel is full — 30 of 30");
                });
        verify(files, never()).saveAndFlush(any());
        verifyNoInteractions(storage);
    }

    @Test
    void aWrongSourceIsRefusedBeforeTheGroupIsRead() {
        assertThatThrownBy(() -> service.upload(USER, GROUP, pdf, "EMAIL"))
                .isInstanceOfSatisfying(ApiException.class, e -> assertThat(e.getField()).isEqualTo("source"));
        verifyNoInteractions(groups, members, storage);
    }

    @Test
    void aChatFileCannotBeRemovedFromThePanel() {
        role(GroupRole.OWNER, false);
        File chat = new File();
        chat.setSource(FileSource.CHAT);
        when(files.findInGroup("f-1", GROUP)).thenReturn(Optional.of(chat));

        assertThatThrownBy(() -> service.delete(USER, GROUP, "f-1"))
                .isInstanceOfSatisfying(ApiException.class, e -> {
                    assertThat(e.getStatus()).isEqualTo(HttpStatus.BAD_REQUEST);
                    assertThat(e.getField()).isEqualTo("id");
                });
        verify(files, never()).delete(any());
        verifyNoInteractions(storage);
    }

    @Test
    void aMemberCannotDeleteAndTheFileIsNotEvenLookedUp() {
        role(GroupRole.MEMBER, false);

        assertThatThrownBy(() -> service.delete(USER, GROUP, "f-1"))
                .isInstanceOfSatisfying(ApiException.class, e -> assertThat(e.getStatus()).isEqualTo(HttpStatus.FORBIDDEN));
        verifyNoInteractions(files, storage);
    }

    @Test
    void aBadSignatureWithoutATokenIsRefusedBeforeAnyRead() {
        when(urls.valid("f-1", "1", "forged")).thenReturn(false);

        assertThatThrownBy(() -> service.download(null, "f-1", "1", "forged"))
                .isInstanceOfSatisfying(ApiException.class, e -> {
                    assertThat(e.getStatus()).isEqualTo(HttpStatus.FORBIDDEN);
                    assertThat(e.getField()).isNull();
                });
        verifyNoInteractions(files, groups, members, storage);
    }

    @Test
    void noSignatureAndNoTokenIsA401() {
        assertThatThrownBy(() -> service.download(null, "f-1", null, null))
                .isInstanceOfSatisfying(ApiException.class, e -> assertThat(e.getStatus()).isEqualTo(HttpStatus.UNAUTHORIZED));
        verifyNoInteractions(files, storage);
    }

    @ParameterizedTest
    @CsvSource({
            "'C:\\fakepath\\hw4.pdf', hw4.pdf",
            "'../../etc/passwd.txt', passwd.txt",
            "'  notes.md  ', notes.md",
            "'a\tb\u0000.txt', ab.txt"
    })
    void namesLoseTheirPathAndControlCharacters(String original, String expected) {
        assertThat(FileService.cleanName(original)).isEqualTo(expected);
    }

    private void role(GroupRole role, boolean locked) {
        if (locked) {
            when(groups.lockById(GROUP)).thenReturn(Optional.of(group));
        }
        when(groups.findById(GROUP)).thenReturn(Optional.of(group));
        GroupMember member = new GroupMember();
        member.setId(new GroupMemberId(GROUP, USER));
        member.setGroup(group);
        member.setUser(new User());
        member.setRole(role);
        when(members.findById(new GroupMemberId(GROUP, USER))).thenReturn(Optional.of(member));
    }
}
