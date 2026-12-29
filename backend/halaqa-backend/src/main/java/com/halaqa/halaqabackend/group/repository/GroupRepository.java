package com.halaqa.halaqabackend.group.repository;

import com.halaqa.halaqabackend.group.entity.Group;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.Optional;

public interface GroupRepository extends JpaRepository<Group, String> {

    // SELECT … FOR UPDATE: two people taking the last seat queue here, so the second sees the group full.
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select g from Group g where g.id = :id")
    Optional<Group> lockById(@Param("id") String id);
}
