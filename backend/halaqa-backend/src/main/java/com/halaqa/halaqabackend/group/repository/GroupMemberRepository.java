package com.halaqa.halaqabackend.group.repository;

import com.halaqa.halaqabackend.group.entity.GroupMember;
import com.halaqa.halaqabackend.group.entity.GroupMemberId;
import com.halaqa.halaqabackend.group.entity.GroupRole;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.Collection;
import java.util.List;

public interface GroupMemberRepository extends JpaRepository<GroupMember, GroupMemberId> {

    @Query("select count(m) from GroupMember m where m.id.groupId = :groupId")
    long countMembers(@Param("groupId") String groupId);

    @Query("""
            select new com.halaqa.halaqabackend.group.repository.GroupCount(m.id.groupId, count(m))
            from GroupMember m where m.id.groupId in :groupIds group by m.id.groupId""")
    List<GroupCount> countByGroups(@Param("groupIds") Collection<String> groupIds);

    @Query("select m from GroupMember m join fetch m.user where m.role = :role and m.id.groupId in :groupIds")
    List<GroupMember> findWithRole(@Param("groupIds") Collection<String> groupIds, @Param("role") GroupRole role);

    @Query("select m from GroupMember m where m.id.userId = :userId and m.id.groupId in :groupIds")
    List<GroupMember> findForUser(@Param("userId") String userId, @Param("groupIds") Collection<String> groupIds);

    @Query("select m from GroupMember m join fetch m.user where m.id.groupId = :groupId order by m.joinedAt, m.id.userId")
    List<GroupMember> findRoster(@Param("groupId") String groupId);

    @Query("select m.id.userId from GroupMember m where m.id.groupId = :groupId")
    List<String> findUserIds(@Param("groupId") String groupId);

    // Succession order for account deletion (§5.3): earliest-joined first.
    @Query("select m from GroupMember m where m.id.groupId = :groupId and m.id.userId <> :excluded order by m.joinedAt, m.id.userId")
    List<GroupMember> findOthersByJoinOrder(@Param("groupId") String groupId, @Param("excluded") String excludedUserId);

    @Query("select m from GroupMember m join fetch m.group where m.id.userId = :userId")
    List<GroupMember> findAllForUser(@Param("userId") String userId);

    @Query("select m.id.groupId from GroupMember m where m.id.userId = :userId")
    List<String> findGroupIds(@Param("userId") String userId);

    @Query("""
            select m.id.userId from GroupMember m
            where m.id.groupId = :groupId and m.role <> com.halaqa.halaqabackend.group.entity.GroupRole.MEMBER""")
    List<String> findLeaderIds(@Param("groupId") String groupId);

    @Query("select count(m) from GroupMember m where m.id.userId = :userId")
    long countGroupsOf(@Param("userId") String userId);

    // §5.2: only names the creator already leads (owner or leader) are refused.
    @Query("""
            select count(m) > 0 from GroupMember m
            where m.id.userId = :userId and m.role <> com.halaqa.halaqabackend.group.entity.GroupRole.MEMBER
              and lower(m.group.name) = lower(:name)""")
    boolean leadsGroupNamed(@Param("userId") String userId, @Param("name") String name);
}
