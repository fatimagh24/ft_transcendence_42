package com.halaqa.halaqabackend.group.repository;

import com.halaqa.halaqabackend.group.entity.JoinRequest;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.Collection;
import java.util.List;
import java.util.Optional;

public interface JoinRequestRepository extends JpaRepository<JoinRequest, String> {

    @Query("select r from JoinRequest r join fetch r.user where r.group.id = :groupId order by r.requestedAt, r.id")
    List<JoinRequest> findQueue(@Param("groupId") String groupId);

    @Query("select r from JoinRequest r where r.group.id = :groupId and r.user.id = :userId")
    Optional<JoinRequest> findFor(@Param("groupId") String groupId, @Param("userId") String userId);

    @Query("""
            select new com.halaqa.halaqabackend.group.repository.GroupCount(r.group.id, count(r))
            from JoinRequest r where r.group.id in :groupIds group by r.group.id""")
    List<GroupCount> countByGroups(@Param("groupIds") Collection<String> groupIds);

    @Query("select r.group.id from JoinRequest r where r.user.id = :userId and r.group.id in :groupIds")
    List<String> findGroupIdsRequestedBy(@Param("userId") String userId, @Param("groupIds") Collection<String> groupIds);

    @Modifying(flushAutomatically = true)
    @Query("delete from JoinRequest r where r.group.id = :groupId and r.user.id = :userId")
    void deleteFor(@Param("groupId") String groupId, @Param("userId") String userId);
}
