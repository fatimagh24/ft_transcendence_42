package com.halaqa.halaqabackend.message.event;

// Published after a message is stored; the socket layer broadcasts it once the transaction commits.
// fresh is false for a clientId retry: broadcast again, but nobody is notified twice.
public record MessagePosted(String messageId, String groupId, boolean fresh) {
}
