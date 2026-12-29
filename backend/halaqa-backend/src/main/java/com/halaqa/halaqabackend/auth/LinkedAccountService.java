package com.halaqa.halaqabackend.auth;

import com.halaqa.halaqabackend.auth.dto.LinkedAccountResponse;
import com.halaqa.halaqabackend.auth.entity.LinkedAccount;
import com.halaqa.halaqabackend.auth.repository.LinkedAccountRepository;
import com.halaqa.halaqabackend.common.exception.BadRequestException;
import com.halaqa.halaqabackend.common.exception.NotFoundException;
import com.halaqa.halaqabackend.user.entity.User;
import com.halaqa.halaqabackend.user.repository.UserRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;

@Service
public class LinkedAccountService {

    public static final String GOOGLE = "google";

    private final LinkedAccountRepository accounts;
    private final UserRepository users;

    public LinkedAccountService(LinkedAccountRepository accounts, UserRepository users) {
        this.accounts = accounts;
        this.users = users;
    }

    @Transactional(readOnly = true)
    public List<LinkedAccountResponse> list(String userId) {
        return List.of(accounts.findForUser(userId, GOOGLE)
                .map(a -> new LinkedAccountResponse(GOOGLE, true, a.getEmail(), a.getCreatedAt()))
                .orElse(new LinkedAccountResponse(GOOGLE, false, null, null)));
    }

    @Transactional
    public List<LinkedAccountResponse> unlink(String userId, String provider) {
        if (!GOOGLE.equals(provider)) {
            throw new NotFoundException("Unknown provider.", "provider");
        }
        User user = users.findById(userId).filter(u -> !u.isDeleted())
                .orElseThrow(() -> new NotFoundException("User not found."));
        LinkedAccount account = accounts.findForUser(userId, provider).orElse(null);
        if (account != null) {
            // Without a password, Google is the only way in; removing it would lock the account.
            if (user.getPasswordHash() == null) {
                throw new BadRequestException("You need at least one sign-in method.", "provider");
            }
            accounts.delete(account);
        }
        return list(userId);
    }
}
