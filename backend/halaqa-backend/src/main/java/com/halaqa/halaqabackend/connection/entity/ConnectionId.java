package com.halaqa.halaqabackend.connection.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Embeddable;

import java.io.Serializable;
import java.util.Objects;

/** userAId is always the smaller id, so a pair is stored once. */
@Embeddable
public class ConnectionId implements Serializable {

    @Column(name = "user_a_id", nullable = false, length = 36)
    private String userAId;

    @Column(name = "user_b_id", nullable = false, length = 36)
    private String userBId;

    public ConnectionId() {
    }

    public ConnectionId(String userAId, String userBId) {
        this.userAId = userAId;
        this.userBId = userBId;
    }

    public String getUserAId() {
        return userAId;
    }

    public void setUserAId(String userAId) {
        this.userAId = userAId;
    }

    public String getUserBId() {
        return userBId;
    }

    public void setUserBId(String userBId) {
        this.userBId = userBId;
    }

    @Override
    public boolean equals(Object o) {
        if (this == o) {
            return true;
        }
        if (!(o instanceof ConnectionId other)) {
            return false;
        }
        return Objects.equals(userAId, other.userAId) && Objects.equals(userBId, other.userBId);
    }

    @Override
    public int hashCode() {
        return Objects.hash(userAId, userBId);
    }
}
