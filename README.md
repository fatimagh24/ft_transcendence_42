*This project has been created as part of the 42 curriculum by felayan, aalkhaso, aalquraa, fghanem.*

# Halaqa

## Description

Halaqa ("study circle" in Arabic) is a workspace for university students. You find a study group for your course, join
it, and work together inside it: a live group chat, a task board, a shared files panel and a members list. Students
also connect with each other, like a small professional network.

Main features:

- Sign up with an email code, sign in with a password or with Google, two-step verification.
- Study groups with one owner, leaders and members; open groups and groups you ask to join.
- A workspace per group: live chat (mentions, replies, files), tasks, files (up to 30 per group), members.
- Explore with search, filters, sort and pages.
- Connections between students, public profiles, online status.
- Notifications in the app (the bell) and by email.
- Export of your data and deletion of your account (GDPR).
- Light and dark theme, desktop and phone.

## Instructions

You need Docker with Docker Compose 2 or newer, Google Chrome, and about 6 GB of free disk space.

```bash
git clone git@github.com:man-Yocto/spaceSync.git
cd spaceSync
cp .env.example .env
```

Fill `.env` (it is never committed):

```bash
openssl rand -hex 16       # POSTGRES_PASSWORD
openssl rand -hex 32       # JWT_SECRET
openssl rand -base64 32    # TOTP_ENC_KEY (exactly 32 bytes)
```

Write any password after `SEED_PASSWORD=`: every demo person signs in with it. `GOOGLE_CLIENT_ID` and
`GOOGLE_CLIENT_SECRET` are needed only for "Continue with Google"; without them the rest of the app works.

Start everything with one command (the first start takes 5 to 10 minutes):

```bash
docker compose up --build -d
docker compose ps        # db, backend, frontend, caddy: healthy
```

| Address | What it is |
|---|---|
| `https://localhost:8443` | The app |
| `https://localhost:8444` | The status page |
| `https://localhost:8445` | The mailbox (Mailpit): every email of the app arrives here |

Demo people, all with the `SEED_PASSWORD`: `alex@halaqa.edu`, `sara@halaqa.edu`, `omar@halaqa.edu`. Use one normal
window and one private window to be two people at once.

Stop with `docker compose stop`, start again with `docker compose up -d`. `docker compose down -v` deletes the data
too; the demo people are made again on the next start.

More details: [DevOps](docs/readme-devops.md) (every variable, the services, backups),
[Frontend](docs/readme-frontend.md), [Backend](docs/readme-backend.md).

For development: `docker compose -f docker-compose.yml -f docker-compose.dev.yml up -d db mailpit backend`, then
`npm install` and `npm run dev` in `frontend/` (the app on `http://localhost:5173`, the mailbox on
`http://localhost:8025`).

## Resources

- React: https://react.dev
- Vite: https://vite.dev
- Tailwind CSS: https://tailwindcss.com/docs
- STOMP over WebSocket (stompjs): https://stomp-js.github.io
- Spring Boot: https://docs.spring.io/spring-boot/
- Spring Data JPA: https://docs.spring.io/spring-data/jpa/reference/
- Flyway: https://documentation.red-gate.com/flyway
- PostgreSQL: https://www.postgresql.org/docs/
- Docker Compose: https://docs.docker.com/compose/
- Caddy: https://caddyserver.com/docs/
- Gatus (status page): https://gatus.io
- Mailpit: https://mailpit.axllent.org
- Google OAuth 2.0: https://developers.google.com/identity/protocols/oauth2
- TOTP (RFC 6238): https://datatracker.ietf.org/doc/html/rfc6238
- GDPR, rights of a person: https://gdpr.eu

**How AI was used.**

- Frontend: Claude Code (Anthropic) was used for writing and reviewing code, the team plans and the automated
  browser tests. Every change was tested by hand before it was committed.
- Backend: AI assistance was used to compare the implementation with the API contract, edit backend code and
  regression tests, run verification, and draft the technical notes.
- DevOps: Claude was used for learning and guidance on Docker Compose, Dockerfiles, Caddy, Gatus and the backup
  scripts, and to review the configuration. The setup was run, tested and checked by hand.

## Team Information

| Member | Login | Roles | Responsible for |
|---|---|---|---|
| Fawaz | felayan | Co-Product Owner (PO), Project Manager (PM), Developer (frontend) | Backlog, planning and task breakdown, the API contract, full-app testing and release checks, the frontend and connecting it to the backend |
| Ahmad (Yocto) | aalkhaso | Co-Product Owner (PO), Technical Lead / Architect, Developer (backend) | Originated the Halaqa concept, backend and database architecture, REST API, permissions, real-time WebSockets, tests |
| Amer | aalquraa | Developer (frontend) | Legal pages, the files counter, the Google error texts, self-hosted fonts, resizable workspace panel, smaller frontend tasks |
| Fatima | fghanem | Developer (DevOps) | Docker Compose, HTTPS with Caddy, the status page, automated backups and recovery |

## Project Management

- The work was split into three written plans (frontend, backend, DevOps): numbered steps, each with its files,
  its test list and its commit message, and dates.
- `docs/HALAQA-API-CONTRACT.md` is the agreement between frontend and backend: every address, name and shape.
- GitHub: one branch per person (`frontend-fawaz`, `frontend-amer`, `backend`, `devops`), merged into `main` step
  by step with `--no-ff`, one person at a time.
- A group chat for daily news, questions and "I am merging" / "done" before and after a merge.

## Technical Stack

| Part | What | Why |
|---|---|---|
| Frontend | React 18, Vite 6, Tailwind CSS 3, lucide-react, @stomp/stompjs, qrcode | Reusable components, a fast build, one design system of colour tokens, live updates over one connection |
| Backend | Java 21, Spring Boot, Spring Data JPA, Spring Security | A typed, tested REST API and a STOMP WebSocket endpoint |
| Database | PostgreSQL 16 with Flyway migrations | Strong constraints for memberships and accounts when many requests come at once; versioned schema |
| Infrastructure | Docker Compose, Caddy (HTTPS), nginx (website), Gatus (status), Mailpit (mailbox) | One command starts everything; HTTPS with a certificate made by Caddy |

## Database Schema

The schema is the versioned SQL in `backend/halaqa-backend/src/main/resources/db/migration`
(details: [backend/docs/schema.md](backend/docs/schema.md)).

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

## Features List

| Feature | Who | What it does |
|---|---|---|
| Accounts | Fawaz, Yocto | Sign up with an email code, sign in, sign out, forgotten password |
| Google sign-in | Yocto, Fawaz, Amer (error texts) | "Continue with Google", link and unlink in Settings |
| Two-step verification | Yocto, Fawaz | Authenticator code at sign-in, 10 recovery codes |
| Home | Fawaz | Focus timer, pinned groups, my tasks with a calendar |
| Groups and Explore | Fawaz, Yocto | My groups, every group, search, filters, sort, pages |
| Group page and settings | Fawaz, Yocto | Join or ask to join, members and roles, join requests, hand over, delete |
| Workspace | Fawaz, Yocto | Live chat with mentions, replies and files; tasks; members; a side panel that drags wider (Amer) |
| Files | Fawaz, Yocto, Amer (counter) | Files panel and chat files, progress, cancel, at most 30 per group |
| Connections | Fawaz, Yocto | Requests, accept, decline, remove, search by name |
| Profile | Fawaz, Yocto | Avatar with cropping, tagline, bio, university, skills, interests, links |
| Notifications | Yocto, Fawaz | The bell, email, settings per type, pause and quiet hours |
| Settings | Fawaz, Yocto | Theme, time format, presence, privacy, password, email change, export, delete account, report a problem |
| Legal pages | Amer | Privacy Policy and Terms of Service, true to the app |
| Docker, HTTPS, status, backups | Fatima | One command, HTTPS, status page, daily backups and recovery |

## Modules

| Module | Points | Who | Why we chose it | How to see it |
|---|---|---|---|---|
| Frameworks, frontend and backend | 2 | Fawaz, Yocto | React and Spring Boot fit a large app with many screens and rules | Every page |
| Real-time features (WebSockets) | 2 | Yocto, Fawaz | A study group needs to talk live | Two windows in one group: a message appears at once |
| User interaction (chat, profile, friends) | 2 | Fawaz, Yocto | Students must find and talk to each other | Chat, open Sara's profile, Connect |
| Standard user management | 2 | Fawaz, Yocto | Every user needs an account, a profile and an online status | Sign up, edit the profile, change the avatar |
| Organization system | 2 | Fawaz, Yocto | Groups with roles are the core of Halaqa | Create a group, make Sara leader, approve a request |
| Design system | 1 | Fawaz | One look on every page, light and dark | Settings, theme Dark |
| Advanced search | 1 | Fawaz, Yocto | Many groups need search and filters | Explore: a word, two filters, a sort |
| File upload and management | 1 | Fawaz, Yocto, Amer | Groups share notes and papers | Workspace, Files, add three files |
| Notification system | 1 | Yocto, Fawaz | People must know what happened in their groups | Sara joins Alex's group: Alex's bell |
| ORM | 1 | Yocto | Typed entities and safe queries | A task is still there after a restart |
| OAuth 2.0 (Google) | 1 | Yocto, Fawaz, Amer | Students already have Google accounts | "Continue with Google" (needs the Google keys) |
| 2FA | 1 | Yocto, Fawaz | Accounts hold private group data | Settings, Security, turn it on, sign in again |
| GDPR | 1 | Yocto, Fawaz | A person can see and delete their data | Settings, Account, Export my data |
| Health check, status page, backups, recovery | 1 | Fatima | The app must survive a lost database | `https://localhost:8444`; the steps in [DevOps](docs/readme-devops.md) |
| Real-time collaborative features | 1 | Fawaz, Yocto | A task board everyone edits together | Both open Tasks; one finishes a task, the other board changes |
| **Total** | **20** | | | 14 to pass |

How each module is made, part by part: [Frontend](docs/readme-frontend.md), [Backend](docs/readme-backend.md),
[DevOps](docs/readme-devops.md).

## Individual Contributions

- **Fawaz:** the frontend and connecting it to the backend, the API contract and the plans. Hard parts: the refresh
  cookie used by two tabs at once (one refresh at a time, across tabs), people looking offline in a hidden tab
  (heart-beats from a worker), a quick F5 signing you out (a 30-second grace on the server).
- **Ahmad (Yocto):** originated the Halaqa idea and built the backend: the API, the database and migrations, permissions, real-time delivery and the integration
  tests. One example: two people taking the last seat of a group at once is safe, because the group row is locked before the check.
- **Amer:** the legal pages, the files counter and its limit of 30, the Google error texts, fonts served from the
  app, the side panel that drags wider, and removing the screens of dropped features.
- **Fatima:** Docker Compose, the website image, HTTPS with Caddy, the status page, backups and recovery. Hard part:
  a backend that was not healthy blocked every other container; the cause was a wrong `TOTP_ENC_KEY`.

## Known limitations

- Chrome shows a certificate warning: Caddy makes its own certificate. Click Advanced, then Proceed to localhost.
- Emails go to the Mailpit mailbox (`https://localhost:8445`), not to real inboxes.
- "Continue with Google" needs `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` in `.env`, and works only on
  `https://localhost:8443` or `http://localhost:5173`.
- The glass effect of the panels is drawn fully only in Chrome.
- Sign-in on a phone works only through `https`: on the development server over a LAN address the session is lost
  on refresh.
