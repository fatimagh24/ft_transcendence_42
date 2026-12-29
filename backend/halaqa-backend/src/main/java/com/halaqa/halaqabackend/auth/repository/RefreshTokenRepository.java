package com.halaqa.halaqabackend.auth.repository;

import com.halaqa.halaqabackend.auth.entity.RefreshToken;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.Instant;
import java.util.Optional;

public interface RefreshTokenRepository extends JpaRepository<RefreshToken, String> {

    Optional<RefreshToken> findByTokenHash(String tokenHash);

    /** A live token of the same sign-in: the rotation copies authTime unchanged. */
    boolean existsByUserIdAndAuthTimeAndRevokedAtIsNull(String userId, Instant authTime);

    @Modifying(flushAutomatically = true, clearAutomatically = true)
    @Query("update RefreshToken t set t.revokedAt = :now where t.user.id = :userId and t.revokedAt is null")
    int revokeAll(@Param("userId") String userId, @Param("now") Instant now);
}
