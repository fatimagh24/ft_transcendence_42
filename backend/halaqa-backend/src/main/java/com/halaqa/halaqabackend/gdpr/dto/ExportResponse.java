package com.halaqa.halaqabackend.gdpr.dto;

import com.halaqa.halaqabackend.auth.dto.LinkedAccountResponse;
import com.halaqa.halaqabackend.connection.dto.ConnectionRequestsResponse;
import com.halaqa.halaqabackend.connection.dto.ConnectionResponse;
import com.halaqa.halaqabackend.group.dto.GroupResponse;
import com.halaqa.halaqabackend.task.dto.TaskResponse;
import com.halaqa.halaqabackend.user.dto.MeResponse;
import com.halaqa.halaqabackend.user.dto.SettingsResponse;

import java.time.Instant;
import java.util.List;
import java.util.Map;

public record ExportResponse(
        MeResponse user,
        SettingsResponse settings,
        List<LinkedAccountResponse> connectedAccounts,
        List<GroupResponse> groups,
        List<TaskResponse> tasks,
        List<ConnectionResponse> connections,
        ConnectionRequestsResponse connectionRequests,
        List<Map<String, Object>> messages,
        List<Map<String, Object>> files,
        Instant exportedAt) {
}
