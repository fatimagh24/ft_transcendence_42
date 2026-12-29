package com.halaqa.halaqabackend.task;

import com.halaqa.halaqabackend.group.dto.IdResponse;
import com.halaqa.halaqabackend.security.AuthUser;
import com.halaqa.halaqabackend.task.dto.CreateTaskRequest;
import com.halaqa.halaqabackend.task.dto.TaskResponse;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import tools.jackson.databind.JsonNode;

import java.util.List;

@RestController
public class TaskController {

    private final TaskService tasks;

    public TaskController(TaskService tasks) {
        this.tasks = tasks;
    }

    @GetMapping("/api/me/tasks")
    public List<TaskResponse> mine(@AuthenticationPrincipal AuthUser me) {
        return tasks.mine(me.id());
    }

    @GetMapping("/api/groups/{id}/tasks")
    public List<TaskResponse> board(@AuthenticationPrincipal AuthUser me, @PathVariable String id) {
        return tasks.board(me.id(), id);
    }

    @PostMapping("/api/groups/{id}/tasks")
    @ResponseStatus(HttpStatus.CREATED)
    public TaskResponse create(@AuthenticationPrincipal AuthUser me, @PathVariable String id,
                               @RequestBody CreateTaskRequest request) {
        return tasks.create(me.id(), id, request);
    }

    @PatchMapping("/api/groups/{id}/tasks/{taskId}")
    public TaskResponse update(@AuthenticationPrincipal AuthUser me, @PathVariable String id, @PathVariable String taskId,
                               @RequestBody JsonNode body) {
        return tasks.update(me.id(), id, taskId, body);
    }

    @DeleteMapping("/api/groups/{id}/tasks/{taskId}")
    public IdResponse delete(@AuthenticationPrincipal AuthUser me, @PathVariable String id, @PathVariable String taskId) {
        return tasks.delete(me.id(), id, taskId);
    }
}
