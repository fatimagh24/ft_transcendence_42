package com.halaqa.halaqabackend.gdpr;

import com.halaqa.halaqabackend.mail.MailService;
import org.springframework.stereotype.Component;
import org.springframework.transaction.event.TransactionalEventListener;

// Sent only once the deletion has committed, to the address the account had.
@Component
class DeletionMail {

    private final MailService mail;

    DeletionMail(MailService mail) {
        this.mail = mail;
    }

    @TransactionalEventListener
    void deleted(AccountDeletion.AccountDeleted e) {
        mail.send(e.email(), "Your Halaqa account was deleted",
                "Hi " + e.name() + ",\n\nYour Halaqa account has been deleted and you have been signed out everywhere. "
                        + "Your messages and tasks stay in their groups under \"Deleted account\".\n\n"
                        + "You can sign up again with this email address at any time.");
    }
}
