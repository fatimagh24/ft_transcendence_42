package com.halaqa.halaqabackend.auth.repository;

import com.halaqa.halaqabackend.auth.entity.RecoveryCode;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;

public interface RecoveryCodeRepository extends JpaRepository<RecoveryCode, String> {

    @Query("select c from RecoveryCode c where c.user.id = :userId and c.usedAt is null")
    List<RecoveryCode> findUnused(@Param("userId") String userId);

    @Modifying(flushAutomatically = true)
    @Query("delete from RecoveryCode c where c.user.id = :userId")
    void deleteAllForUser(@Param("userId") String userId);
}
