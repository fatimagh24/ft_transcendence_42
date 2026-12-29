package com.halaqa.halaqabackend.user.repository;

import com.halaqa.halaqabackend.user.entity.UserPin;
import com.halaqa.halaqabackend.user.entity.UserPinId;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;

public interface UserPinRepository extends JpaRepository<UserPin, UserPinId> {

    @Query("select p.id.groupId from UserPin p where p.id.userId = :userId order by p.position")
    List<String> findGroupIds(@Param("userId") String userId);

    @Modifying(flushAutomatically = true, clearAutomatically = true)
    @Query("delete from UserPin p where p.id.userId = :userId")
    void deleteAllForUser(@Param("userId") String userId);
}
