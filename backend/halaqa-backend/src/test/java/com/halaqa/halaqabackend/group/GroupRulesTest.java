package com.halaqa.halaqabackend.group;

import com.halaqa.halaqabackend.common.exception.BadRequestException;
import com.halaqa.halaqabackend.group.GroupPermissions.Action;
import com.halaqa.halaqabackend.group.entity.Group;
import com.halaqa.halaqabackend.group.entity.GroupRole;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.EnumSource;

import java.util.Arrays;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class GroupRulesTest {

    @ParameterizedTest
    @EnumSource(Action.class)
    void ownerMayDoEverything(Action action) {
        assertThat(GroupPermissions.can(GroupRole.OWNER, action)).isTrue();
    }

    @ParameterizedTest
    @EnumSource(Action.class)
    void memberMayDoNothingPrivileged(Action action) {
        assertThat(GroupPermissions.can(GroupRole.MEMBER, action)).isFalse();
        assertThat(GroupPermissions.can(null, action)).isFalse();
    }

    @Test
    void leaderGetsTheSharedHalfOnly() {
        List<Action> allowed = Arrays.stream(Action.values()).filter(a -> GroupPermissions.can(GroupRole.LEADER, a)).toList();
        assertThat(allowed).containsExactlyInAnyOrder(Action.EDIT_DETAILS, Action.MANAGE_JOIN_REQUESTS,
                Action.REMOVE_MEMBER, Action.MANAGE_TASKS, Action.MANAGE_FILES);
    }

    @Test
    void initialsComeFromTheCourseElseTheName() {
        assertThat(GroupViews.initials(group("Algorithms study", "CS401"))).isEqualTo("CS");
        assertThat(GroupViews.initials(group("algorithms study", ""))).isEqualTo("AS");
        assertThat(GroupViews.initials(group("!!! ???", ""))).isEqualTo("GP");
    }

    @Test
    void fieldRules() {
        assertThat(GroupService.course(" cs101 ")).isEqualTo("CS101");
        for (String cover : List.of("https://example.com/x.png", "/assets/../secret.webp", "/assets/group-unknown.webp")) {
            assertThatThrownBy(() -> GroupService.cover(cover)).hasFieldOrPropertyWithValue("field", "cover");
        }
        assertThat(GroupService.cover("")).isEqualTo(GroupService.DEFAULT_COVER);
        assertThat(GroupService.tags(Arrays.asList(" a ", null, "", "a", "b"))).containsExactly("a", "b");
        assertThat(GroupService.maxMembers(5, 5)).isEqualTo(5);

        assertThatThrownBy(() -> GroupService.name("  ")).isInstanceOf(BadRequestException.class);
        assertThatThrownBy(() -> GroupService.name("x".repeat(61))).isInstanceOf(BadRequestException.class);
        assertThatThrownBy(() -> GroupService.course("X".repeat(13))).isInstanceOf(BadRequestException.class);
        assertThatThrownBy(() -> GroupService.description("x".repeat(501))).isInstanceOf(BadRequestException.class);
        assertThatThrownBy(() -> GroupService.tags(List.of("1", "2", "3", "4", "5", "6", "7", "8", "9")))
                .isInstanceOf(BadRequestException.class);
        assertThatThrownBy(() -> GroupService.tags(List.of("x".repeat(25)))).isInstanceOf(BadRequestException.class);
        assertThatThrownBy(() -> GroupService.maxMembers(1, 0)).isInstanceOf(BadRequestException.class);
        assertThatThrownBy(() -> GroupService.maxMembers(4, 5))
                .isInstanceOf(BadRequestException.class)
                .hasMessageContaining("already has 5 members");
    }

    private static Group group(String name, String course) {
        Group group = new Group();
        group.setName(name);
        group.setCourse(course);
        return group;
    }
}
