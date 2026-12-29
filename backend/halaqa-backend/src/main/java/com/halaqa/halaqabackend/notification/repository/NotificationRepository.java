package com.halaqa.halaqabackend.notification.repository;

import com.halaqa.halaqabackend.notification.entity.Notification;
import com.halaqa.halaqabackend.notification.entity.NotificationType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.Collection;
import java.util.List;
import java.util.Optional;

public interface NotificationRepository extends JpaRepository<Notification, String> {

    @Query("""
            select n from Notification n left join fetch n.actor left join fetch n.group
            where n.user.id = :userId and n.held = false
            order by n.deliverAt desc, n.id desc limit 100""")
    List<Notification> findDelivered(@Param("userId") String userId);

    @Query("select n from Notification n left join fetch n.actor left join fetch n.group where n.id = :id")
    Optional<Notification> findView(@Param("id") String id);

    // One statement, so two deletes of the same row at once give 1 and 0 rows, never a stale-state error.
    @Modifying
    @Query("delete from Notification n where n.id = :id and n.user.id = :userId")
    int deleteOwn(@Param("id") String id, @Param("userId") String userId);

    @Modifying(clearAutomatically = true)
    @Query("update Notification n set n.read = true where n.user.id = :userId and n.id in :ids and n.read = false")
    int markRead(@Param("userId") String userId, @Param("ids") Collection<String> ids);

    @Modifying(clearAutomatically = true)
    @Query("update Notification n set n.read = true where n.user.id = :userId and n.read = false")
    int markAllRead(@Param("userId") String userId);

    @Modifying
    @Query("delete from Notification n where n.user.id = :userId and n.group.id = :groupId and n.type = :type")
    int deleteForGroup(@Param("userId") String userId, @Param("groupId") String groupId, @Param("type") NotificationType type);

    // One MESSAGES row per (user, group), bumped in place: the partial unique index makes two
    // messages arriving at once add up instead of creating two rows.
    @Transactional
    @Query(nativeQuery = true, value = """
            insert into notifications (id, user_id, actor_id, group_id, group_name, type, title, target_type,
                                       target_id, read, count, created_at, deliver_at, held)
            values (:id, :userId, :actorId, :groupId, :groupName, 'MESSAGES', '1 unread message in ' || :groupName,
                    'WORKSPACE', :groupId, false, 1, :now, :now, :held)
            on conflict (user_id, group_id) where type = 'MESSAGES' do update set
                count = notifications.count + 1,
                title = (notifications.count + 1) || ' unread messages in ' || excluded.group_name,
                group_name = excluded.group_name,
                actor_id = excluded.actor_id,
                read = false,
                deliver_at = excluded.deliver_at,
                held = excluded.held
            returning id""")
    String bumpMessages(@Param("id") String id, @Param("userId") String userId, @Param("actorId") String actorId,
                        @Param("groupId") String groupId, @Param("groupName") String groupName,
                        @Param("now") Instant now, @Param("held") boolean held);

    @Query("select distinct n.user.id from Notification n where n.held = true")
    List<String> findUsersWithHeld();

    @Query("select n from Notification n where n.user.id = :userId and n.held = true")
    List<Notification> findHeld(@Param("userId") String userId);
}
