package com.halaqa.halaqabackend.notification;

import com.halaqa.halaqabackend.group.GroupTestBase;
import com.halaqa.halaqabackend.user.entity.User;

import java.util.List;

abstract class NotificationTestBase extends GroupTestBase {

    protected List<String> titles(User user) {
        return jdbc.queryForList("select title from notifications where user_id = ? order by created_at, id",
                String.class, user.getId());
    }

    protected List<String> typed(User user, String type) {
        return jdbc.queryForList("select title from notifications where user_id = ? and type = ? order by created_at, id",
                String.class, user.getId(), type);
    }

    protected String target(User user, String title) {
        return jdbc.queryForObject("select target_type || ':' || coalesce(target_id, '') from notifications "
                + "where user_id = ? and title = ?", String.class, user.getId(), title);
    }
}
