package com.halaqa.halaqabackend.support.repository;

import com.halaqa.halaqabackend.support.entity.SupportRequest;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.Optional;

public interface SupportRequestRepository extends JpaRepository<SupportRequest, String> {

    boolean existsByTicketCode(String ticketCode);

    @Query("select r from SupportRequest r join fetch r.user left join fetch r.attachments where r.id = :id")
    Optional<SupportRequest> findForMail(@Param("id") String id);
}
