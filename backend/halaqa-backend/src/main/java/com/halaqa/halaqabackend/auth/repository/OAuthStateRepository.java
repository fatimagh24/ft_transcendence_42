package com.halaqa.halaqabackend.auth.repository;

import com.halaqa.halaqabackend.auth.entity.OAuthState;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.Instant;
import java.util.Optional;

public interface OAuthStateRepository extends JpaRepository<OAuthState, String> {

    @Query("select s from OAuthState s left join fetch s.user where s.stateHash = :hash")
    Optional<OAuthState> findByHash(@Param("hash") String hash);

    @Modifying
    @Query("delete from OAuthState s where s.expiresAt < :now")
    int deleteExpired(@Param("now") Instant now);
}
