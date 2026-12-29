package com.halaqa.halaqabackend.auth;

import com.halaqa.halaqabackend.auth.entity.VerificationCode;
import com.halaqa.halaqabackend.auth.repository.VerificationCodeRepository;
import com.halaqa.halaqabackend.common.exception.BadRequestException;
import com.halaqa.halaqabackend.common.exception.TooManyRequestsException;
import com.halaqa.halaqabackend.security.TokenHasher;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.Optional;

import static com.halaqa.halaqabackend.auth.entity.VerificationCodeType.VERIFY_EMAIL;
import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class VerificationCodeServiceTest {

    private static final Instant NOW = Instant.parse("2026-09-14T10:00:00Z");
    private static final String EMAIL = "a@x.io";

    @Mock
    VerificationCodeRepository codes;

    VerificationCodeService service() {
        return new VerificationCodeService(codes, Clock.fixed(NOW, ZoneOffset.UTC));
    }

    @Test
    void issueStoresOnlyTheHashAndBurnsOlderCodes() {
        String raw = service().issue(EMAIL, VERIFY_EMAIL, null);

        ArgumentCaptor<VerificationCode> saved = ArgumentCaptor.forClass(VerificationCode.class);
        verify(codes).burnAll(EMAIL, VERIFY_EMAIL, NOW);
        verify(codes).save(saved.capture());
        assertThat(raw).matches("\\d{6}");
        assertThat(saved.getValue().getCodeHash()).isEqualTo(TokenHasher.sha256(raw)).isNotEqualTo(raw);
        assertThat(saved.getValue().getExpiresAt()).isEqualTo(NOW.plus(VerificationCodeService.TTL));
    }

    @Test
    void sixthSendWithinTenMinutesIsRateLimited() {
        when(codes.countByEmailAndTypeAndCreatedAtAfter(EMAIL, VERIFY_EMAIL, NOW.minus(VerificationCodeService.TTL)))
                .thenReturn(5L);

        assertThatThrownBy(() -> service().issue(EMAIL, VERIFY_EMAIL, null))
                .isInstanceOf(TooManyRequestsException.class)
                .hasFieldOrPropertyWithValue("code", "RATE_LIMITED");
        verify(codes, never()).save(any());
    }

    @Test
    void rightCodeIsConsumedOnce() {
        VerificationCode code = code("123456", NOW.plusSeconds(60));
        when(codes.findFirstByEmailAndTypeAndUsedAtIsNullOrderByCreatedAtDesc(EMAIL, VERIFY_EMAIL)).thenReturn(Optional.of(code));

        service().consume(EMAIL, VERIFY_EMAIL, " 123456 ");

        assertThat(code.getUsedAt()).isEqualTo(NOW);
    }

    @Test
    void wrongCodeCountsAnAttempt() {
        VerificationCode code = code("123456", NOW.plusSeconds(60));
        when(codes.findFirstByEmailAndTypeAndUsedAtIsNullOrderByCreatedAtDesc(EMAIL, VERIFY_EMAIL)).thenReturn(Optional.of(code));

        assertThatThrownBy(() -> service().consume(EMAIL, VERIFY_EMAIL, "000000"))
                .isInstanceOf(BadRequestException.class)
                .hasFieldOrPropertyWithValue("field", "code")
                .hasFieldOrPropertyWithValue("code", "INVALID_CODE");
        assertThat(code.getAttempts()).isEqualTo(1);
        assertThat(code.getUsedAt()).isNull();
    }

    @Test
    void fifthWrongAttemptBurnsTheCode() {
        VerificationCode code = code("123456", NOW.plusSeconds(60));
        code.setAttempts(4);
        when(codes.findFirstByEmailAndTypeAndUsedAtIsNullOrderByCreatedAtDesc(EMAIL, VERIFY_EMAIL)).thenReturn(Optional.of(code));

        assertThatThrownBy(() -> service().consume(EMAIL, VERIFY_EMAIL, "000000")).isInstanceOf(BadRequestException.class);
        assertThat(code.getUsedAt()).isEqualTo(NOW);
    }

    @Test
    void expiredCodeSaysSo() {
        VerificationCode code = code("123456", NOW.minusSeconds(1));
        when(codes.findFirstByEmailAndTypeAndUsedAtIsNullOrderByCreatedAtDesc(EMAIL, VERIFY_EMAIL)).thenReturn(Optional.of(code));

        assertThatThrownBy(() -> service().consume(EMAIL, VERIFY_EMAIL, "123456"))
                .hasFieldOrPropertyWithValue("code", "EXPIRED_CODE");
    }

    @Test
    void noActiveCodeIsExpired() {
        when(codes.findFirstByEmailAndTypeAndUsedAtIsNullOrderByCreatedAtDesc(EMAIL, VERIFY_EMAIL)).thenReturn(Optional.empty());

        assertThatThrownBy(() -> service().consume(EMAIL, VERIFY_EMAIL, "123456"))
                .hasFieldOrPropertyWithValue("code", "EXPIRED_CODE");
    }

    private static VerificationCode code(String raw, Instant expiresAt) {
        VerificationCode code = new VerificationCode();
        code.setEmail(EMAIL);
        code.setType(VERIFY_EMAIL);
        code.setCodeHash(TokenHasher.sha256(raw));
        code.setExpiresAt(expiresAt);
        return code;
    }
}
