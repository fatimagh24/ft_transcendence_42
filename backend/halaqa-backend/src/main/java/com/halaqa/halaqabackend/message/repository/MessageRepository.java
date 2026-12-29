package com.halaqa.halaqabackend.message.repository;

import com.halaqa.halaqabackend.message.entity.Message;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.Instant;
import java.util.List;
import java.util.Optional;

public interface MessageRepository extends JpaRepository<Message, String> {

    @Query("""
            select m from Message m left join fetch m.author left join fetch m.file
            where m.group.id = :groupId
            order by m.createdAt desc, m.id desc""")
    List<Message> findNewest(@Param("groupId") String groupId, Pageable page);

    // Keyset paging: everything strictly older than the cursor message, ties broken by id.
    @Query("""
            select m from Message m left join fetch m.author left join fetch m.file
            where m.group.id = :groupId
              and (m.createdAt < :time or (m.createdAt = :time and m.id < :id))
            order by m.createdAt desc, m.id desc""")
    List<Message> findBefore(@Param("groupId") String groupId, @Param("time") Instant time, @Param("id") String id,
                             Pageable page);

    @Query("select m from Message m left join fetch m.author left join fetch m.file where m.id = :id")
    Optional<Message> findView(@Param("id") String id);

    @Query("""
            select m from Message m join fetch m.group left join fetch m.author
            left join fetch m.replyTo r left join fetch r.author
            where m.id = :id""")
    Optional<Message> findForNotification(@Param("id") String id);

    @Query("select m from Message m where m.id = :id and m.group.id = :groupId")
    Optional<Message> findInGroup(@Param("id") String id, @Param("groupId") String groupId);

    @Query("select m from Message m where m.group.id = :groupId and m.clientId = :clientId")
    Optional<Message> findByClientId(@Param("groupId") String groupId, @Param("clientId") String clientId);

    @Query("select count(m) from Message m where m.group.id = :groupId")
    long countInGroup(@Param("groupId") String groupId);

    @Query("select count(m) > 0 from Message m where m.file.id = :fileId")
    boolean isAttached(@Param("fileId") String fileId);
}
