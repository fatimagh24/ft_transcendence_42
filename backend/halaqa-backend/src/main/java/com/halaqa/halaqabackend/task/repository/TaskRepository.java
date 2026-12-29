package com.halaqa.halaqabackend.task.repository;

import com.halaqa.halaqabackend.task.entity.Task;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.Instant;
import java.util.List;
import java.util.Optional;

public interface TaskRepository extends JpaRepository<Task, String> {

    @Query("""
            select t from Task t left join fetch t.assignee join fetch t.createdBy
            where t.group.id = :groupId
            order by t.createdAt, t.id""")
    List<Task> findBoard(@Param("groupId") String groupId);

    // Mine and Everyone tasks, only in groups the user is still in.
    @Query("""
            select t from Task t join fetch t.group g left join fetch t.assignee join fetch t.createdBy
            where (t.assignee.id = :userId or t.assignee is null)
              and g.id in (select m.id.groupId from GroupMember m where m.id.userId = :userId)
            order by t.dueAt, t.id""")
    List<Task> findMine(@Param("userId") String userId);

    @Query("""
            select t.id from Task t
            where t.status = com.halaqa.halaqabackend.task.entity.TaskStatus.IN_PROGRESS
              and t.dueNotifiedAt is null and t.dueAt > :now and t.dueAt <= :soon""")
    List<String> findDueSoon(@Param("now") Instant now, @Param("soon") Instant soon);

    // Claiming first means two runs (or two instances) never remind twice.
    @Modifying
    @Query("update Task t set t.dueNotifiedAt = :now where t.id = :id and t.dueNotifiedAt is null")
    int claimDueReminder(@Param("id") String id, @Param("now") Instant now);

    @Query("select t from Task t left join fetch t.assignee join fetch t.group where t.id = :id")
    Optional<Task> findWithGroup(@Param("id") String id);

    @Query("select t from Task t left join fetch t.assignee join fetch t.createdBy where t.id = :id and t.group.id = :groupId")
    Optional<Task> findInGroup(@Param("id") String id, @Param("groupId") String groupId);

    @Query("""
            select count(t) from Task t
            where t.group.id = :groupId and t.assignee.id = :userId and t.id <> :exceptId
              and t.status = com.halaqa.halaqabackend.task.entity.TaskStatus.IN_PROGRESS""")
    long countOpen(@Param("groupId") String groupId, @Param("userId") String userId, @Param("exceptId") String exceptId);
}
