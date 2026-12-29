package com.halaqa.halaqabackend.connection.repository;

import com.halaqa.halaqabackend.connection.entity.Connection;
import com.halaqa.halaqabackend.connection.entity.ConnectionId;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.Collection;
import java.util.List;

public interface ConnectionRepository extends JpaRepository<Connection, ConnectionId> {

    // The other side of every connection the user has among the given ids, in one query.
    @Query("""
            select case when c.id.userAId = :userId then c.id.userBId else c.id.userAId end
            from Connection c
            where (c.id.userAId = :userId and c.id.userBId in :others)
               or (c.id.userBId = :userId and c.id.userAId in :others)""")
    List<String> connectedAmong(@Param("userId") String userId, @Param("others") Collection<String> others);

    @Query("""
            select c from Connection c join fetch c.userA join fetch c.userB
            where (c.id.userAId = :userId and c.userB.deletedAt is null)
               or (c.id.userBId = :userId and c.userA.deletedAt is null)
            order by c.createdAt desc""")
    List<Connection> findAllOf(@Param("userId") String userId);
}
