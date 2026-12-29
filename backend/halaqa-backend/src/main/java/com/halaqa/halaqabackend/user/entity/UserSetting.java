package com.halaqa.halaqabackend.user.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Convert;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.MapsId;
import jakarta.persistence.OneToOne;
import jakarta.persistence.Table;

import org.hibernate.annotations.OnDelete;
import org.hibernate.annotations.OnDeleteAction;

import java.time.Instant;
import java.time.LocalTime;

/** One row per user; defaults match §4.3. Presence lives on {@link User}. */
@Entity
@Table(name = "user_settings")
public class UserSetting {

    @Id
    @Column(name = "user_id", length = 36)
    private String userId;

    @MapsId
    @OneToOne(fetch = FetchType.LAZY, optional = false)
    @OnDelete(action = OnDeleteAction.CASCADE)
    @JoinColumn(name = "user_id", nullable = false)
    private User user;

    @Convert(converter = Theme.Converter.class)
    @Column(name = "theme", nullable = false, length = 10)
    private Theme theme = Theme.LIGHT;

    @Convert(converter = TimeFormat.Converter.class)
    @Column(name = "time_format", nullable = false, length = 5)
    private TimeFormat timeFormat = TimeFormat.H12;

    @Column(name = "show_email", nullable = false)
    private boolean showEmail;

    @Convert(converter = MessagesMode.Converter.class)
    @Column(name = "messages_mode", nullable = false, length = 10)
    private MessagesMode messagesMode = MessagesMode.MENTIONS;

    @Column(name = "messages_in_app", nullable = false)
    private boolean messagesInApp = true;

    @Column(name = "messages_email", nullable = false)
    private boolean messagesEmail = true;

    @Column(name = "task_assigned_in_app", nullable = false)
    private boolean taskAssignedInApp = true;

    @Column(name = "task_assigned_email", nullable = false)
    private boolean taskAssignedEmail = true;

    @Column(name = "task_due_in_app", nullable = false)
    private boolean taskDueInApp = true;

    @Column(name = "task_due_email", nullable = false)
    private boolean taskDueEmail = true;

    @Column(name = "task_updates_in_app", nullable = false)
    private boolean taskUpdatesInApp = true;

    @Column(name = "task_updates_email", nullable = false)
    private boolean taskUpdatesEmail;

    @Column(name = "group_activity_in_app", nullable = false)
    private boolean groupActivityInApp = true;

    @Column(name = "group_activity_email", nullable = false)
    private boolean groupActivityEmail;

    @Column(name = "join_requests_in_app", nullable = false)
    private boolean joinRequestsInApp = true;

    @Column(name = "join_requests_email", nullable = false)
    private boolean joinRequestsEmail = true;

    @Column(name = "connections_in_app", nullable = false)
    private boolean connectionsInApp = true;

    @Column(name = "connections_email", nullable = false)
    private boolean connectionsEmail = true;

    @Column(name = "pause_until")
    private Instant pauseUntil;

    @Convert(converter = PauseDuration.Converter.class)
    @Column(name = "pause_duration", nullable = false, length = 10)
    private PauseDuration pauseDuration = PauseDuration.MINUTES_30;

    @Column(name = "pause_custom", nullable = false, length = 5)
    private String pauseCustom = "01:00";

    @Column(name = "quiet_hours_enabled", nullable = false)
    private boolean quietHoursEnabled;

    @Column(name = "quiet_hours_start", nullable = false)
    private LocalTime quietHoursStart = LocalTime.of(22, 0);

    @Column(name = "quiet_hours_end", nullable = false)
    private LocalTime quietHoursEnd = LocalTime.of(7, 0);

    @Column(name = "time_zone", nullable = false, length = 64)
    private String timeZone = "UTC";

    public String getUserId() {
        return userId;
    }

    public void setUserId(String userId) {
        this.userId = userId;
    }

    public User getUser() {
        return user;
    }

    public void setUser(User user) {
        this.user = user;
    }

    public Theme getTheme() {
        return theme;
    }

    public void setTheme(Theme theme) {
        this.theme = theme;
    }

    public TimeFormat getTimeFormat() {
        return timeFormat;
    }

    public void setTimeFormat(TimeFormat timeFormat) {
        this.timeFormat = timeFormat;
    }

    public boolean isShowEmail() {
        return showEmail;
    }

    public void setShowEmail(boolean showEmail) {
        this.showEmail = showEmail;
    }

    public MessagesMode getMessagesMode() {
        return messagesMode;
    }

    public void setMessagesMode(MessagesMode messagesMode) {
        this.messagesMode = messagesMode;
    }

    public boolean isMessagesInApp() {
        return messagesInApp;
    }

    public void setMessagesInApp(boolean messagesInApp) {
        this.messagesInApp = messagesInApp;
    }

    public boolean isMessagesEmail() {
        return messagesEmail;
    }

    public void setMessagesEmail(boolean messagesEmail) {
        this.messagesEmail = messagesEmail;
    }

    public boolean isTaskAssignedInApp() {
        return taskAssignedInApp;
    }

    public void setTaskAssignedInApp(boolean taskAssignedInApp) {
        this.taskAssignedInApp = taskAssignedInApp;
    }

    public boolean isTaskAssignedEmail() {
        return taskAssignedEmail;
    }

    public void setTaskAssignedEmail(boolean taskAssignedEmail) {
        this.taskAssignedEmail = taskAssignedEmail;
    }

    public boolean isTaskDueInApp() {
        return taskDueInApp;
    }

    public void setTaskDueInApp(boolean taskDueInApp) {
        this.taskDueInApp = taskDueInApp;
    }

    public boolean isTaskDueEmail() {
        return taskDueEmail;
    }

    public void setTaskDueEmail(boolean taskDueEmail) {
        this.taskDueEmail = taskDueEmail;
    }

    public boolean isTaskUpdatesInApp() {
        return taskUpdatesInApp;
    }

    public void setTaskUpdatesInApp(boolean taskUpdatesInApp) {
        this.taskUpdatesInApp = taskUpdatesInApp;
    }

    public boolean isTaskUpdatesEmail() {
        return taskUpdatesEmail;
    }

    public void setTaskUpdatesEmail(boolean taskUpdatesEmail) {
        this.taskUpdatesEmail = taskUpdatesEmail;
    }

    public boolean isGroupActivityInApp() {
        return groupActivityInApp;
    }

    public void setGroupActivityInApp(boolean groupActivityInApp) {
        this.groupActivityInApp = groupActivityInApp;
    }

    public boolean isGroupActivityEmail() {
        return groupActivityEmail;
    }

    public void setGroupActivityEmail(boolean groupActivityEmail) {
        this.groupActivityEmail = groupActivityEmail;
    }

    public boolean isJoinRequestsInApp() {
        return joinRequestsInApp;
    }

    public void setJoinRequestsInApp(boolean joinRequestsInApp) {
        this.joinRequestsInApp = joinRequestsInApp;
    }

    public boolean isJoinRequestsEmail() {
        return joinRequestsEmail;
    }

    public void setJoinRequestsEmail(boolean joinRequestsEmail) {
        this.joinRequestsEmail = joinRequestsEmail;
    }

    public boolean isConnectionsInApp() {
        return connectionsInApp;
    }

    public void setConnectionsInApp(boolean connectionsInApp) {
        this.connectionsInApp = connectionsInApp;
    }

    public boolean isConnectionsEmail() {
        return connectionsEmail;
    }

    public void setConnectionsEmail(boolean connectionsEmail) {
        this.connectionsEmail = connectionsEmail;
    }

    public Instant getPauseUntil() {
        return pauseUntil;
    }

    public void setPauseUntil(Instant pauseUntil) {
        this.pauseUntil = pauseUntil;
    }

    public PauseDuration getPauseDuration() {
        return pauseDuration;
    }

    public void setPauseDuration(PauseDuration pauseDuration) {
        this.pauseDuration = pauseDuration;
    }

    public String getPauseCustom() {
        return pauseCustom;
    }

    public void setPauseCustom(String pauseCustom) {
        this.pauseCustom = pauseCustom;
    }

    public boolean isQuietHoursEnabled() {
        return quietHoursEnabled;
    }

    public void setQuietHoursEnabled(boolean quietHoursEnabled) {
        this.quietHoursEnabled = quietHoursEnabled;
    }

    public LocalTime getQuietHoursStart() {
        return quietHoursStart;
    }

    public void setQuietHoursStart(LocalTime quietHoursStart) {
        this.quietHoursStart = quietHoursStart;
    }

    public LocalTime getQuietHoursEnd() {
        return quietHoursEnd;
    }

    public void setQuietHoursEnd(LocalTime quietHoursEnd) {
        this.quietHoursEnd = quietHoursEnd;
    }

    public String getTimeZone() {
        return timeZone;
    }

    public void setTimeZone(String timeZone) {
        this.timeZone = timeZone;
    }
}
