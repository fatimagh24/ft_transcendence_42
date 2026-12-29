package com.halaqa.halaqabackend.auth;

import com.halaqa.halaqabackend.auth.dto.LinkedAccountResponse;
import com.halaqa.halaqabackend.auth.entity.LinkedAccount;
import com.halaqa.halaqabackend.auth.repository.LinkedAccountRepository;
import com.halaqa.halaqabackend.common.exception.BadRequestException;
import com.halaqa.halaqabackend.common.exception.NotFoundException;
import com.halaqa.halaqabackend.user.entity.User;
import com.halaqa.halaqabackend.user.repository.UserRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.mockito.junit.jupiter.MockitoSettings;
import org.mockito.quality.Strictness;

import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
@MockitoSettings(strictness = Strictness.LENIENT)
class LinkedAccountServiceTest {

    @Mock LinkedAccountRepository accounts;
    @Mock UserRepository users;

    private LinkedAccountService service;
    private User user;
    private LinkedAccount google;

    @BeforeEach
    void setUp() {
        service = new LinkedAccountService(accounts, users);
        user = new User();
        user.setId("u-1");
        user.setPasswordHash("hash");
        google = new LinkedAccount();
        google.setEmail("alex@gmail.com");
        when(users.findById("u-1")).thenReturn(Optional.of(user));
    }

    @Test
    void listsGoogleConnectedOrNot() {
        when(accounts.findForUser("u-1", "google")).thenReturn(Optional.of(google));
        assertThat(service.list("u-1")).containsExactly(new LinkedAccountResponse("google", true, "alex@gmail.com", null));

        when(accounts.findForUser("u-1", "google")).thenReturn(Optional.empty());
        assertThat(service.list("u-1")).containsExactly(new LinkedAccountResponse("google", false, null, null));
    }

    @Test
    void unlinkRemovesGoogleWhenAPasswordRemains() {
        when(accounts.findForUser("u-1", "google")).thenReturn(Optional.of(google));

        service.unlink("u-1", "google");

        verify(accounts).delete(google);
    }

    @Test
    void unlinkRefusesTheLastSignInMethod() {
        user.setPasswordHash(null);
        when(accounts.findForUser("u-1", "google")).thenReturn(Optional.of(google));

        assertThatThrownBy(() -> service.unlink("u-1", "google"))
                .isInstanceOf(BadRequestException.class)
                .hasFieldOrPropertyWithValue("field", "provider");
        verify(accounts, never()).delete(any());
    }

    @Test
    void unknownProviderIs404() {
        assertThatThrownBy(() -> service.unlink("u-1", "github")).isInstanceOf(NotFoundException.class);
    }
}
