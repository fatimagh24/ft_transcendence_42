package com.halaqa.halaqabackend.user.entity;

/** A profile link, e.g. { "label": "GitHub", "url": "https://…" } (§4.1). */
public record Link(String label, String url) {
}
