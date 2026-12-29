package com.halaqa.halaqabackend.security;

// Every session of this user is over (tokenVersion bumped): open sockets close too, after commit.
public record SessionsEnded(String userId) {
}
