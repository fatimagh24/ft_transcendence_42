package com.halaqa.halaqabackend.gdpr.dto;

import com.halaqa.halaqabackend.common.dto.Person;

import java.util.List;

public record DeletionResponse(List<String> deletedGroupIds, List<Promotion> promoted) {

    public record Promotion(String groupId, Person user) {
    }
}
