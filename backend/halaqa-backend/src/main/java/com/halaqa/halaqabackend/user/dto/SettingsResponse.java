package com.halaqa.halaqabackend.user.dto;

import com.fasterxml.jackson.annotation.JsonProperty;
import com.halaqa.halaqabackend.user.entity.MessagesMode;
import com.halaqa.halaqabackend.user.entity.PauseDuration;
import com.halaqa.halaqabackend.user.entity.Presence;
import com.halaqa.halaqabackend.user.entity.Theme;
import com.halaqa.halaqabackend.user.entity.TimeFormat;

import java.time.Instant;

// Exactly the §4.3 keys, spelled as the contract spells them.
public record SettingsResponse(
        Theme theme,
        TimeFormat timeFormat,
        MessagesMode messagesMode,
        @JsonProperty("messages_inApp") boolean messagesInApp,
        @JsonProperty("messages_email") boolean messagesEmail,
        @JsonProperty("taskAssigned_inApp") boolean taskAssignedInApp,
        @JsonProperty("taskAssigned_email") boolean taskAssignedEmail,
        @JsonProperty("taskDue_inApp") boolean taskDueInApp,
        @JsonProperty("taskDue_email") boolean taskDueEmail,
        @JsonProperty("taskUpdates_inApp") boolean taskUpdatesInApp,
        @JsonProperty("taskUpdates_email") boolean taskUpdatesEmail,
        @JsonProperty("groupActivity_inApp") boolean groupActivityInApp,
        @JsonProperty("groupActivity_email") boolean groupActivityEmail,
        @JsonProperty("joinRequests_inApp") boolean joinRequestsInApp,
        @JsonProperty("joinRequests_email") boolean joinRequestsEmail,
        @JsonProperty("connections_inApp") boolean connectionsInApp,
        @JsonProperty("connections_email") boolean connectionsEmail,
        Instant pauseUntil,
        PauseDuration pauseDuration,
        String pauseCustom,
        boolean quietHoursEnabled,
        String quietHoursStart,
        String quietHoursEnd,
        String timeZone,
        Presence presence,
        boolean showEmail,
        boolean twoFactorEnabled) {
}
