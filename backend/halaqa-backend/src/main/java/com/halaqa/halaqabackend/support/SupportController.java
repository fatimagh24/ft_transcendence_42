package com.halaqa.halaqabackend.support;

import com.halaqa.halaqabackend.security.AuthUser;
import com.halaqa.halaqabackend.support.dto.SupportResponse;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

import java.util.List;

@RestController
public class SupportController {

    private final SupportService support;

    public SupportController(SupportService support) {
        this.support = support;
    }

    @PostMapping(value = "/api/support", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @ResponseStatus(HttpStatus.CREATED)
    public SupportResponse submit(@AuthenticationPrincipal AuthUser me,
                                  @RequestParam(required = false) String category,
                                  @RequestParam(required = false) String message,
                                  @RequestParam(value = "attachments", required = false) List<MultipartFile> attachments) {
        return support.submit(me.id(), category, message, attachments);
    }
}
