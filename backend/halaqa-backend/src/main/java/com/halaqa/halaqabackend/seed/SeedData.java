package com.halaqa.halaqabackend.seed;

import java.util.List;

// The shape of seed/demo.json: the frontend's mock data, with times counted back from the moment the seed runs.
record SeedData(String demoUser, List<Person> people, List<Group> groups, List<Task> tasks, List<FileRow> files,
                List<Message> messages, List<Connection> connections, List<ConnectionRequest> connectionRequests,
                List<JoinRequest> joinRequests, List<Notification> notifications) {

    record Person(String key, String name, String tagline, String presence, boolean deleted) {
    }

    record Group(String key, String name, String course, String category, String type, String membershipType,
                 int maxMembers, String description, List<String> tags, String cover, String accent,
                 long createdMinutesAgo, long lastActiveMinutesAgo, List<Member> members) {
    }

    record Member(String key, String role, long joinedMinutesAgo) {
    }

    record Task(String group, String title, String assignee, String status, long dueInMinutes, String createdBy,
                long createdMinutesAgo) {
    }

    record FileRow(String key, String group, String name, String contentType, String uploadedBy, String source,
                   long minutesAgo) {
    }

    record Message(String key, String group, String author, String type, String content, List<String> mentions,
                   String replyTo, String file, long minutesAgo) {
    }

    record Connection(String a, String b, long minutesAgo) {
    }

    record ConnectionRequest(String from, String to, long minutesAgo) {
    }

    record JoinRequest(String group, String user, long minutesAgo) {
    }

    record Notification(String user, String type, String title, String group, String actor, String targetType,
                        String targetId, boolean read, long minutesAgo) {
    }
}
