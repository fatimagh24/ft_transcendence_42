package com.halaqa.halaqabackend.support;

import com.halaqa.halaqabackend.config.HalaqaProperties;
import com.halaqa.halaqabackend.mail.MailService;
import com.halaqa.halaqabackend.storage.FileStorage;
import com.halaqa.halaqabackend.support.repository.SupportRequestRepository;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.event.TransactionalEventListener;

// The team's inbox is the address the app sends from (MAIL_FROM): §0.3 has no other one.
@Component
class SupportMail {

    private final SupportRequestRepository requests;
    private final FileStorage storage;
    private final MailService mail;
    private final String team;

    SupportMail(SupportRequestRepository requests, FileStorage storage, MailService mail, HalaqaProperties properties) {
        this.requests = requests;
        this.storage = storage;
        this.mail = mail;
        this.team = properties.mailFrom();
    }

    @TransactionalEventListener
    @Transactional(propagation = Propagation.REQUIRES_NEW, readOnly = true)
    void submitted(SupportService.Submitted e) {
        requests.findForMail(e.requestId()).ifPresent(request -> mail.send(team, request.getUser().getEmail(),
                "[" + request.getTicketCode() + "] " + request.getCategory() + " report",
                "From: " + request.getUser().getName() + " <" + request.getUser().getEmail() + ">\n"
                        + "User id: " + request.getUser().getId() + "\n"
                        + "Ticket: " + request.getTicketCode() + "\n"
                        + "Category: " + request.getCategory() + "\n\n"
                        + request.getMessage(),
                request.getAttachments().stream()
                        .map(a -> new MailService.Attachment(a.getName(), a.getContentType(), storage.read(a.getStoragePath())))
                        .toList()));
    }
}
