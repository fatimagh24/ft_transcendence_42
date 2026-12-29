package com.halaqa.halaqabackend.auth;

import com.halaqa.halaqabackend.auth.entity.VerificationCode;
import com.halaqa.halaqabackend.common.exception.BadRequestException;
import com.halaqa.halaqabackend.common.exception.ConflictException;
import com.halaqa.halaqabackend.mail.MailService;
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

import static com.halaqa.halaqabackend.auth.entity.VerificationCodeType.CHANGE_EMAIL;
import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.contains;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
@MockitoSettings(strictness = Strictness.LENIENT)
class EmailChangeServiceTest {

    @Mock UserRepository users;
    @Mock VerificationCodeService codes;
    @Mock MailService mail;

    private EmailChangeService service;
    private User user;

    @BeforeEach
    void setUp() {
        service = new EmailChangeService(users, codes, mail);
        user = new User();
        user.setId("u-1");
        user.setEmail("old@x.io");
        when(users.findById("u-1")).thenReturn(Optional.of(user));
    }

    @Test
    void requestMailsTheLinkToTheNewAddressAndSetsPending() {
        when(codes.issueToken("new@x.io", CHANGE_EMAIL, user, EmailChangeService.LINK_TTL)).thenReturn("tok");

        assertThat(service.request("u-1", " New@X.io ", "https://localhost")).isEqualTo("new@x.io");

        assertThat(user.getPendingEmail()).isEqualTo("new@x.io");
        assertThat(user.getEmail()).isEqualTo("old@x.io");
        verify(mail).send(eq("new@x.io"), anyString(), contains("https://localhost/api/me/email/confirm?token=tok"));
    }

    @Test
    void requestRefusesCurrentAndTakenAddresses() {
        assertThatThrownBy(() -> service.request("u-1", "OLD@x.io", "b"))
                .isInstanceOf(BadRequestException.class).hasFieldOrPropertyWithValue("field", "email");
        when(users.existsByEmail("taken@x.io")).thenReturn(true);
        assertThatThrownBy(() -> service.request("u-1", "taken@x.io", "b"))
                .isInstanceOf(ConflictException.class).hasFieldOrPropertyWithValue("code", "EMAIL_TAKEN");
    }

    @Test
    void confirmSwapsTheAddress() {
        user.setPendingEmail("new@x.io");
        when(codes.consumeToken("tok", CHANGE_EMAIL)).thenReturn(Optional.of(code("new@x.io")));

        assertThat(service.confirm("tok")).contains("new@x.io");
        assertThat(user.getEmail()).isEqualTo("new@x.io");
        assertThat(user.getPendingEmail()).isNull();
    }

    @Test
    void confirmIgnoresSupersededOrTakenOrUnknownLinks() {
        user.setPendingEmail("newer@x.io");
        when(codes.consumeToken("tok", CHANGE_EMAIL)).thenReturn(Optional.of(code("new@x.io")));
        assertThat(service.confirm("tok")).isEmpty();

        user.setPendingEmail("new@x.io");
        when(users.existsByEmail("new@x.io")).thenReturn(true);
        assertThat(service.confirm("tok")).isEmpty();

        when(codes.consumeToken("ghost", CHANGE_EMAIL)).thenReturn(Optional.empty());
        assertThat(service.confirm("ghost")).isEmpty();
        assertThat(user.getEmail()).isEqualTo("old@x.io");
    }

    private VerificationCode code(String email) {
        VerificationCode code = new VerificationCode();
        code.setUser(user);
        code.setEmail(email);
        return code;
    }
}
