# Database schema

The schema is defined by the versioned SQL in `backend/halaqa-backend/src/main/resources/db/migration`. Identifiers are strings. Application timestamps use PostgreSQL timestamps with time zone.

```mermaid
erDiagram
    users ||--o{ group_members : joins
    groups ||--o{ group_members : includes
    groups ||--o{ files : stores
    groups ||--o{ tasks : assigns
    groups ||--o{ messages : contains
    files o|--o{ messages : attaches
    messages o|--o{ messages : replies
```

| Table | Key fields and SQL types | Purpose and relationships |
|---|---|---|
| users | id varchar(36), email varchar(254), password_hash varchar(255), token_version int | Account and profile. A case-insensitive unique index identifies the email. |
| user_settings | user_id varchar(36), time_zone varchar(64), quiet_hours_start time | One preferences row per user controls notification channels and delivery times. |
| pending_registrations | email varchar(254), password_hash varchar(255), expires_at timestamptz | Holds a registration until email verification creates the account. |
| verification_codes | id varchar(36), user_id varchar(36), email varchar(254), code_hash varchar(255) | One-time proofs associated with an email and optionally an existing user. |
| refresh_tokens | id varchar(36), user_id varchar(36), token_hash varchar(255), auth_time timestamptz | Rotating credentials for a user's sessions. |
| linked_accounts | id varchar(36), user_id varchar(36), provider_user_id varchar(255) | Maps a provider identity to a local account. |
| oauth_states | id varchar(36), state_hash varchar(64), user_id varchar(36), expires_at timestamptz | One-time Google round trip. Linking references the signed-in user. |
| two_factor | user_id varchar(36), secret varchar(255), enabled boolean | One encrypted TOTP configuration per user. |
| login_challenges | id varchar(36), user_id varchar(36), attempts int, expires_at timestamptz | Holds a sign-in pending second-factor verification. |
| recovery_codes | id varchar(36), user_id varchar(36), used_at timestamptz | Single-use recovery proofs for a user. |
| groups | id varchar(36), name varchar(60), max_members int | Study-group metadata. Ownership is a role in group_members. |
| group_members | group_id varchar(36), user_id varchar(36), role varchar(10) | Composite primary key prevents duplicate membership. |
| join_requests | id varchar(36), group_id varchar(36), user_id varchar(36), requested_at timestamptz | Admission queue for each group. |
| user_pins | user_id varchar(36), group_id varchar(36), position smallint | Composite primary key. Each user has two available positions. |
| files | id varchar(36), group_id varchar(36), uploaded_by varchar(36), size_bytes bigint, storage_path text | Metadata for a panel or chat upload. The bytes live in file storage. |
| messages | id varchar(36), group_id varchar(36), author_id varchar(36), reply_to_id varchar(36), file_id varchar(36) | Group chat. Replies reference messages and attachments reference files. |
| tasks | id varchar(36), group_id varchar(36), created_by varchar(36), assignee_id varchar(36), due_at timestamptz | A null assignee denotes an Everyone task. |
| connections | user_a_id varchar(36), user_b_id varchar(36) | Composite key representing an accepted connection between two users. |
| connection_requests | id varchar(36), from_user_id varchar(36), to_user_id varchar(36) | Directional request between two users. |
| notifications | id varchar(36), user_id varchar(36), actor_id varchar(36), group_id varchar(36), held boolean | Recipient, optional actor and group, delivery state and navigation target. |
| support_requests | id varchar(36), user_id varchar(36), category varchar(50), message varchar(500) | Support ticket submitted by an authenticated user. |
| support_attachments | id varchar(36), request_id varchar(36), storage_path text, position int | Ordered screenshots belonging to a ticket. |
| flyway_schema_history | installed_rank integer, version varchar(50), checksum integer, success boolean | Flyway's migration ledger, independent of application accounts. |
