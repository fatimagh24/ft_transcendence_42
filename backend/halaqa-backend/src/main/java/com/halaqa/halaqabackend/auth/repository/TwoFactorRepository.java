package com.halaqa.halaqabackend.auth.repository;

import com.halaqa.halaqabackend.auth.entity.TwoFactor;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface TwoFactorRepository extends JpaRepository<TwoFactor, String> {

    @Query("select count(t) > 0 from TwoFactor t where t.userId = :userId and t.enabled = true")
    boolean isEnabled(@Param("userId") String userId);
}
