package com.halaqa.halaqabackend.auth.repository;

import com.halaqa.halaqabackend.auth.entity.LinkedAccount;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.Optional;

public interface LinkedAccountRepository extends JpaRepository<LinkedAccount, String> {

    @Query("select a from LinkedAccount a where a.user.id = :userId and a.provider = :provider")
    Optional<LinkedAccount> findForUser(@Param("userId") String userId, @Param("provider") String provider);

    Optional<LinkedAccount> findByProviderAndProviderUserId(String provider, String providerUserId);
}
