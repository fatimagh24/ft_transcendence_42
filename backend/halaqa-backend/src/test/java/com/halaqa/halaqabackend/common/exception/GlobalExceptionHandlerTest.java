package com.halaqa.halaqabackend.common.exception;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.boot.webmvc.test.autoconfigure.WebMvcTest;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;

@WebMvcTest(controllers = GlobalExceptionHandlerTest.ProbeController.class)
@AutoConfigureMockMvc(addFilters = false)
@Import({GlobalExceptionHandler.class, GlobalExceptionHandlerTest.ProbeController.class})
class GlobalExceptionHandlerTest {

    record Body(@NotBlank(message = "Name is required.") String name) {
    }

    @RestController
    static class ProbeController {
        @GetMapping("/probe/missing")
        void missing() {
            throw new NotFoundException("Group not found.");
        }

        @GetMapping("/probe/conflict")
        void conflict() {
            throw new ConflictException("This group is full.", "capacity");
        }

        @GetMapping("/probe/coded")
        void coded() {
            throw new ConflictException("Taken.", "email").withCode("EMAIL_TAKEN");
        }

        @PostMapping("/probe/body")
        void body(@Valid @RequestBody Body body) {
        }
    }

    @Autowired
    MockMvc mvc;

    @Test
    void apiExceptionKeepsStatusAndNullField() throws Exception {
        mvc.perform(get("/probe/missing"))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.message").value("Group not found."))
                .andExpect(jsonPath("$.field").isEmpty());
    }

    @Test
    void apiExceptionCarriesField() throws Exception {
        mvc.perform(get("/probe/conflict"))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.field").value("capacity"));
    }

    @Test
    void codeIsSentOnlyWhenSet() throws Exception {
        mvc.perform(get("/probe/coded"))
                .andExpect(jsonPath("$.code").value("EMAIL_TAKEN"));
        mvc.perform(get("/probe/conflict"))
                .andExpect(jsonPath("$.code").doesNotExist());
    }

    @Test
    void validationReportsFieldName() throws Exception {
        mvc.perform(post("/probe/body").contentType(MediaType.APPLICATION_JSON).content("{\"name\":\"\"}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.message").value("Name is required."))
                .andExpect(jsonPath("$.field").value("name"));
    }

    @Test
    void brokenJsonIsGeneric() throws Exception {
        mvc.perform(post("/probe/body").contentType(MediaType.APPLICATION_JSON).content("{\"name\":"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.message").value("The request body is not valid JSON."))
                .andExpect(jsonPath("$.field").isEmpty());
    }

    @Test
    void wrongMethodStays405() throws Exception {
        mvc.perform(post("/probe/missing")).andExpect(status().isMethodNotAllowed());
    }

    @Test
    void unknownPathUsesErrorResponse() throws Exception {
        mvc.perform(get("/nope"))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.message").value("Not found."))
                .andExpect(jsonPath("$.field").isEmpty());
    }

    @Test
    void wrongContentTypeStays415() throws Exception {
        mvc.perform(post("/probe/body").contentType(MediaType.TEXT_PLAIN).content("name"))
                .andExpect(status().isUnsupportedMediaType());
    }
}
