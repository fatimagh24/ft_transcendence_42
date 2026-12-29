package com.halaqa.halaqabackend.socket;

import java.util.Optional;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

// The destinations of §8.3, and nothing else.
final class Destinations {

    private static final Pattern GROUP_TOPIC = Pattern.compile("^/topic/groups/([^/]+)/(messages|tasks|presence)$");
    private static final Pattern SEND = Pattern.compile("^/app/groups/[^/]+/messages$");
    private static final Pattern USER_QUEUE = Pattern.compile("^/user/queue/(notifications|errors)$");

    private Destinations() {
    }

    static Optional<String> groupOfTopic(String destination) {
        if (destination == null) {
            return Optional.empty();
        }
        Matcher m = GROUP_TOPIC.matcher(destination);
        return m.matches() ? Optional.of(m.group(1)) : Optional.empty();
    }

    static boolean isUserQueue(String destination) {
        return destination != null && USER_QUEUE.matcher(destination).matches();
    }

    static boolean isSend(String destination) {
        return destination != null && SEND.matcher(destination).matches();
    }

    static String messages(String groupId) {
        return "/topic/groups/" + groupId + "/messages";
    }

    static String tasks(String groupId) {
        return "/topic/groups/" + groupId + "/tasks";
    }

    static String presence(String groupId) {
        return "/topic/groups/" + groupId + "/presence";
    }
}
