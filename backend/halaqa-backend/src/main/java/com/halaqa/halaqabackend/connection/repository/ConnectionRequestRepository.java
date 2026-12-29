package com.halaqa.halaqabackend.connection.repository;

import com.halaqa.halaqabackend.connection.entity.ConnectionRequest;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.Collection;
import java.util.List;
import java.util.Optional;

public interface ConnectionRequestRepository extends JpaRepository<ConnectionRequest, String> {

    @Query("""
            select r from ConnectionRequest r
            where (r.fromUser.id = :userId and r.toUser.id in :others)
               or (r.toUser.id = :userId and r.fromUser.id in :others)""")
    List<ConnectionRequest> pendingAmong(@Param("userId") String userId, @Param("others") Collection<String> others);

    @Query("""
            select r from ConnectionRequest r join fetch r.fromUser join fetch r.toUser
            where (r.fromUser.id = :userId and r.toUser.deletedAt is null)
               or (r.toUser.id = :userId and r.fromUser.deletedAt is null)
            order by r.createdAt, r.id""")
    List<ConnectionRequest> findAllOf(@Param("userId") String userId);

    @Query("select r from ConnectionRequest r join fetch r.fromUser join fetch r.toUser where r.id = :id")
    Optional<ConnectionRequest> findWithUsers(@Param("id") String id);
}
