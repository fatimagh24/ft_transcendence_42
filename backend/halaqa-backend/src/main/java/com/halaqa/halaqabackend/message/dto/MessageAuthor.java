package com.halaqa.halaqabackend.message.dto;

import com.halaqa.halaqabackend.common.dto.Person;

// §8.1: a Person plus kind. Group threads only ever carry USER.
public record MessageAuthor(String id, String name, String initials, String avatarUrl, boolean deleted, String kind) {

    public static MessageAuthor user(Person person) {
        return new MessageAuthor(person.id(), person.name(), person.initials(), person.avatarUrl(), person.deleted(), "USER");
    }
}
