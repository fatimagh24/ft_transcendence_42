package com.halaqa.halaqabackend.group.dto;

public record SeatInfo(int capacity, long memberCount, boolean isFull, long seatsLeft) {

    public static SeatInfo of(int capacity, long memberCount) {
        return new SeatInfo(capacity, memberCount, memberCount >= capacity, Math.max(0, capacity - memberCount));
    }
}
