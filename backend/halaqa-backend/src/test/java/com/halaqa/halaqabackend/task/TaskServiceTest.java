package com.halaqa.halaqabackend.task;

import com.halaqa.halaqabackend.common.exception.ApiException;
import com.halaqa.halaqabackend.group.GroupAccess;
import com.halaqa.halaqabackend.group.entity.Group;
import com.halaqa.halaqabackend.group.entity.GroupMember;
import com.halaqa.halaqabackend.group.entity.GroupMemberId;
import com.halaqa.halaqabackend.group.entity.GroupRole;
import com.halaqa.halaqabackend.group.repository.GroupMemberRepository;
import com.halaqa.halaqabackend.group.repository.GroupRepository;
import com.halaqa.halaqabackend.task.dto.CreateTaskRequest;
import com.halaqa.halaqabackend.task.entity.Task;
import com.halaqa.halaqabackend.task.repository.TaskRepository;
import com.halaqa.halaqabackend.user.entity.User;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.http.HttpStatus;
import tools.jackson.databind.json.JsonMapper;

import java.time.Clock;
import java.time.Instant;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class TaskServiceTest {

    private static final String GROUP = "g-1";
    private static final String ME = "u-me";

    @Mock
    private TaskRepository tasks;
    @Mock
    private GroupRepository groups;
    @Mock
    private GroupMemberRepository members;
    @Mock
    private ApplicationEventPublisher events;

    private TaskService service;
    private final Group group = new Group();
    private final JsonMapper json = JsonMapper.builder().build();

    @BeforeEach
    void setUp() {
        service = new TaskService(tasks, members, new GroupAccess(groups, members), events, Clock.systemUTC());
        group.setId(GROUP);
        when(groups.lockById(GROUP)).thenReturn(Optional.of(group));
        when(groups.findById(GROUP)).thenReturn(Optional.of(group));
    }

    @Test
    void aMemberCannotCreateAndNothingIsSaved() {
        as(GroupRole.MEMBER);

        assertThatThrownBy(() -> service.create(ME, GROUP, new CreateTaskRequest("x", null, "2026-12-01T00:00:00Z")))
                .isInstanceOfSatisfying(ApiException.class, e -> assertThat(e.getStatus()).isEqualTo(HttpStatus.FORBIDDEN));
        verifyNoInteractions(tasks, events);
    }

    @Test
    void aLeaderCannotFinishSomeoneElsesTaskAndNothingChanges() {
        as(GroupRole.LEADER);
        Task task = taskFor("u-other");
        when(tasks.findInGroup("t-1", GROUP)).thenReturn(Optional.of(task));

        assertThatThrownBy(() -> service.update(ME, GROUP, "t-1", json.readTree("{\"status\":\"DONE\"}")))
                .isInstanceOfSatisfying(ApiException.class, e -> {
                    assertThat(e.getStatus()).isEqualTo(HttpStatus.FORBIDDEN);
                    assertThat(e.getField()).isEqualTo("status");
                });
        assertThat(task.getStatus().name()).isEqualTo("IN_PROGRESS");
        verify(events, never()).publishEvent(any());
    }

    @Test
    void aPatchMixingAllowedAndForbiddenKeysChangesNothing() {
        as(GroupRole.MEMBER);
        Task task = taskFor(ME);
        when(tasks.findInGroup("t-1", GROUP)).thenReturn(Optional.of(task));

        assertThatThrownBy(() -> service.update(ME, GROUP, "t-1", json.readTree("{\"status\":\"DONE\",\"title\":\"mine now\"}")))
                .isInstanceOfSatisfying(ApiException.class, e -> assertThat(e.getStatus()).isEqualTo(HttpStatus.FORBIDDEN));
        assertThat(task.getTitle()).isEqualTo("Task");
        assertThat(task.getStatus().name()).isEqualTo("IN_PROGRESS");
    }

    private void as(GroupRole role) {
        GroupMember me = new GroupMember();
        me.setId(new GroupMemberId(GROUP, ME));
        me.setGroup(group);
        me.setUser(user(ME));
        me.setRole(role);
        when(members.findById(new GroupMemberId(GROUP, ME))).thenReturn(Optional.of(me));
    }

    private Task taskFor(String assigneeId) {
        Task task = new Task();
        task.setGroup(group);
        task.setTitle("Task");
        task.setDueAt(Instant.parse("2026-12-01T00:00:00Z"));
        task.setAssignee(user(assigneeId));
        return task;
    }

    private static User user(String id) {
        User user = new User();
        user.setId(id);
        user.setName("Someone");
        return user;
    }
}
