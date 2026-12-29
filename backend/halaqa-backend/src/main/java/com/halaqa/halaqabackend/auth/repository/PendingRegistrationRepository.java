package com.halaqa.halaqabackend.auth.repository;

import com.halaqa.halaqabackend.auth.entity.PendingRegistration;
import org.springframework.data.jpa.repository.JpaRepository;

public interface PendingRegistrationRepository extends JpaRepository<PendingRegistration, String> {
}
