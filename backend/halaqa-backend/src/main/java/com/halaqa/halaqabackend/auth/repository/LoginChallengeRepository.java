package com.halaqa.halaqabackend.auth.repository;

import com.halaqa.halaqabackend.auth.entity.LoginChallenge;
import org.springframework.data.jpa.repository.JpaRepository;

public interface LoginChallengeRepository extends JpaRepository<LoginChallenge, String> {
}
