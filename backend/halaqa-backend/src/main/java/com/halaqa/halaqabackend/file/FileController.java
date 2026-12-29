package com.halaqa.halaqabackend.file;

import com.halaqa.halaqabackend.file.dto.FileResponse;
import com.halaqa.halaqabackend.group.dto.IdResponse;
import com.halaqa.halaqabackend.security.AuthUser;
import org.springframework.core.io.Resource;
import org.springframework.http.ContentDisposition;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

import java.nio.charset.StandardCharsets;
import java.util.List;

@RestController
public class FileController {

    private final FileService files;

    public FileController(FileService files) {
        this.files = files;
    }

    @GetMapping("/api/groups/{id}/files")
    public List<FileResponse> list(@AuthenticationPrincipal AuthUser me, @PathVariable String id,
                                   @RequestParam(required = false) String source) {
        return files.list(me.id(), id, source);
    }

    @PostMapping("/api/groups/{id}/files")
    @ResponseStatus(HttpStatus.CREATED)
    public FileResponse upload(@AuthenticationPrincipal AuthUser me, @PathVariable String id,
                               @RequestParam(value = "file", required = false) MultipartFile file,
                               @RequestParam(value = "source", required = false) String source) {
        return files.upload(me.id(), id, file, source);
    }

    @DeleteMapping("/api/groups/{id}/files/{fileId}")
    public IdResponse delete(@AuthenticationPrincipal AuthUser me, @PathVariable String id, @PathVariable String fileId) {
        return files.delete(me.id(), id, fileId);
    }

    // inline, so a PDF previews in the tab; the client's Download link adds the download attribute.
    @GetMapping("/api/files/{fileId}")
    public ResponseEntity<Resource> bytes(@AuthenticationPrincipal AuthUser me, @PathVariable String fileId,
                                          @RequestParam(required = false) String exp,
                                          @RequestParam(required = false) String sig) {
        FileService.Download file = files.download(me == null ? null : me.id(), fileId, exp, sig);
        MediaType type = MediaType.parseMediaType(file.contentType());
        if ("text".equals(type.getType())) {
            type = new MediaType(type, StandardCharsets.UTF_8);
        }
        return ResponseEntity.ok()
                .contentType(type)
                .contentLength(file.sizeBytes())
                .header(HttpHeaders.CONTENT_DISPOSITION,
                        ContentDisposition.inline().filename(file.name(), StandardCharsets.UTF_8).build().toString())
                .body(file.bytes());
    }
}
