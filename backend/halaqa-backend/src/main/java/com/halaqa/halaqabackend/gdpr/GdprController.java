package com.halaqa.halaqabackend.gdpr;

import com.halaqa.halaqabackend.auth.AccountChallenge;
import com.halaqa.halaqabackend.auth.dto.ChallengeRequest;
import com.halaqa.halaqabackend.gdpr.dto.DeletionResponse;
import com.halaqa.halaqabackend.gdpr.dto.ExportResponse;
import com.halaqa.halaqabackend.security.AuthUser;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.Map;

@RestController
@RequestMapping("/api/me")
public class GdprController {

    private final AccountChallenge challenge;
    private final DataExport export;
    private final AccountDeletion deletion;

    public GdprController(AccountChallenge challenge, DataExport export, AccountDeletion deletion) {
        this.challenge = challenge;
        this.export = export;
        this.deletion = deletion;
    }

    @PostMapping("/deletion-code")
    public Map<String, String> deletionCode(@AuthenticationPrincipal AuthUser me) {
        return Map.of("sentTo", challenge.sendDeletionCode(me.id()));
    }

    @PostMapping("/export")
    public ExportResponse export(@AuthenticationPrincipal AuthUser me,
                                 @RequestBody(required = false) ChallengeRequest proof) {
        challenge.check(me.id(), proof);
        return export.export(me.id());
    }

    @DeleteMapping
    public DeletionResponse delete(@AuthenticationPrincipal AuthUser me,
                                   @RequestBody(required = false) ChallengeRequest proof) {
        challenge.check(me.id(), proof);
        return deletion.delete(me.id());
    }
}
