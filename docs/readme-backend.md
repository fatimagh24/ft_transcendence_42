# Backend contribution

## Backend stack

Spring Boot serves the REST API and STOMP endpoint. Java 21 provides the runtime and typed request and response records. PostgreSQL enforces membership and identity constraints across concurrent requests. Flyway versions schema changes for existing installations. Spring Data JPA handles entity relationships and transactional writes. Targeted SQL handles notification counters and database locks.

## Database schema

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

## Features built

- Registration, email verification, password recovery, Google sign-in and second-factor authentication.
- Profiles, presence, account settings, connections and group discovery.
- Group admission, ownership transfer, tasks, chat, file sharing and private notifications.
- Support tickets with attachments, data export and account deletion.

## Modules

| Module | Implementation and demonstration |
|---|---|
| Framework | Start Spring Boot and request `/actuator/health`. |
| WebSockets | Connect two members to `/ws`, subscribe to the group, and send a chat message. |
| User interaction | Send and accept a connection request from two accounts. |
| User management | Edit a profile and preferences using the signed-in account. |
| Organizations | Create a group, admit a member and transfer ownership. |
| Search | Use the group explorer with a search term, category and page. |
| Files | Upload a panel file as a leader and open the signed URL as a member. |
| Notifications | Assign a task to another member and open that member's notification list. |
| ORM | Create a task and read it again after restarting the service. Its relationships persist in PostgreSQL. |
| Google | Choose Google sign-in through the frontend and return to the app through the configured callback. |
| 2FA | Enroll an authenticator, verify a code and sign in again using a second factor. |
| GDPR | Request an account export, then exercise deletion with a disposable account. |
| Real-time collaborative features | Open the same group workspace in two accounts; update a task or upload a file and observe the live broadcast. |

## Contribution

The backend owns the API contract implementation, migrations, permissions, persistence, realtime delivery and integration tests. Group admission locks the group row before checking capacity. Chat retries use client message IDs. Notifications run after commit so recipients see changes that are already available to read.

## How AI was used

AI assistance was used to compare the implementation with the API contract, edit backend code and regression tests, run verification, and draft these technical notes.
