package com.halaqa.halaqabackend.auth.repository;

import com.halaqa.halaqabackend.auth.entity.VerificationCode;
import com.halaqa.halaqabackend.auth.entity.VerificationCodeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.Instant;
import java.util.Optional;

public interface VerificationCodeRepository extends JpaRepository<VerificationCode, String> {

    Optional<VerificationCode> findFirstByEmailAndTypeAndUsedAtIsNullOrderByCreatedAtDesc(String email, VerificationCodeType type);

    long countByEmailAndTypeAndCreatedAtAfter(String email, VerificationCodeType type, Instant after);

    Optional<VerificationCode> findByCodeHashAndType(String codeHash, VerificationCodeType type);

    @Modifying(flushAutomatically = true)
    @Query("update VerificationCode c set c.usedAt = :now where c.email = :email and c.type = :type and c.usedAt is null")
    void burnAll(@Param("email") String email, @Param("type") VerificationCodeType type, @Param("now") Instant now);
}
