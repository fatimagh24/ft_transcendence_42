# Halaqa — API Contract v3

**Status: authoritative.** Where this file and any plan document disagree, this file wins.
Frontend, backend and DevOps work in parallel against it, each on its own branch and in
its own files (§0.1). Nobody changes a name, a path, a shape or an environment variable
here without telling the others (§13).

- Frontend: React 18 + Vite 6 + Tailwind 3 in `frontend/` — today a mock layer in
  `frontend/src/data/` and `frontend/src/services/` returns exactly these shapes, so the
  swap is one `api.*` call per function (§1.0).
- Backend: Spring Boot 4 · Java 21 · Spring Data JPA · PostgreSQL 16 · Flyway ·
  Spring Security (JWT) · Spring WebSocket (STOMP) in `backend/` — implements exactly
  these responses.
- DevOps: Docker Compose · Caddy (HTTPS) · Mailpit · Gatus (status page) · backups, at the
  root and in `deploy/`.

## Changelog

v2.1 — open questions from the backend audit, resolved. Each line: section — change — who it affects.

- Header — backend is Spring Boot 4 — backend.
- §0.3 — new variable `TOTP_ENC_KEY` (32 bytes, base64; AES-GCM key for 2FA secrets) — backend, devops.
- §1.6 — the field list is non-exhaustive; adds `role`, `mentions`, `status`, `userId`, `code` — backend, frontend.
- §3.2 — `register` stores a pending registration (`pending_registrations`); `/verify` creates the user and deletes it — backend.
- §3.2 — Google callback sets the refresh cookie and redirects to `FRONTEND_URL/auth/callback` (or `?error=…`); the client then calls `/refresh` — backend, frontend.
- §3.2 — `/login/2fa` errors use `field: "code"` — backend, frontend.
- §4.1 — `pinnedGroupIds` is stored in `user_pins` (position 0..1), at most 2 — backend.
- §4.2 — `POST /api/me/password/set` needs the token's `auth_time` (last real sign-in, copied unchanged by `/refresh`) within the last 10 minutes, else `403 field: "currentPassword"` — backend, frontend.
- §4.3 — `presence` is stored once, on the user; settings returns it and `PATCH` may change it. `twoFactorEnabled` is read-only there (`400` if sent) — backend, frontend.
- §5.1 — the group shape adds `pendingRequest` (boolean, the viewer's own request) — backend, frontend.
- §6.3 — `GET /api/me/tasks` includes Everyone tasks — backend, frontend.
- §8.1 — `system` is server-only: a client sending it gets `400 field: "type"` — backend, frontend.
- §8.1 — the ownership hand-over line reads `"<name> is now the owner"` — backend.
- §8.1 — a reply to your message counts as a mention for notifications (§10.3 wins) — backend.
- §8.2 — the `/messages` envelope: `page` is `0`, `size` is `limit`, `total` is the group's message count — backend, frontend.
- §8.3 — SEND adds `mentions` (string[]) and `replyToId` (string or `null`) — backend, frontend.
- §9 — multipart upload has a `source` form field (`PANEL` · `CHAT`, default `PANEL`) — backend, frontend.
- §9 — `DELETE /api/groups/{id}/files/{fileId}` on a `CHAT` file is `400 field: "id"` — backend, frontend.
- §10.1 — the 2FA secret is encrypted with AES-GCM under `TOTP_ENC_KEY` — backend.
- §10.2 — deletion hand-over follows §5.3 for owners; leaders and members just lose the membership — backend.
- §10.2 — soft delete rewrites the email to `deleted+<id>@invalid`, so the address can register again — backend.
- §10.3 — the notification shape adds `count` (integer, `null` except on `MESSAGES`) — backend, frontend.
- §10.4 — support requires sign-in; the ticket id is `HLQ-` plus 6 uppercase letters or digits, unique — backend, frontend.
- §11.2 — the relay passes `token`, `sources` and `error` unchanged and rewrites `done` with the backend's stored `messageId` — backend, AI.

v2.2 — details fixed while building the backend.

- §1.6 — an error body may also carry `code` (e.g. `EMAIL_TAKEN`, `INVALID_CODE`), omitted when there is none; §1.0 already reads it — backend.
- §3.2 — `register`, `verify/send` and `logout` answer `204` with no body; `verify/send` answers the same whether or not a sign-up is waiting — backend.
- §3.2 — a wrong email or password is `400 field: "password"`, `code: "INVALID_CREDENTIALS"`; codes are `INVALID_CODE` / `EXPIRED_CODE` (`field: "code"`), and a 6th code request within 10 minutes is `429 RATE_LIMITED` — backend.
- §3.2 — `password/forgot` answers `200 {}`; `password/reset` answers `204`, and a used or expired `resetToken` is `400 code: "INVALID_RESET_TOKEN"` — backend.
- §4.1 — `GET /api/users/{id}` also leaves out `pendingEmail`, and answers `404` for a deleted account — backend.
- §4.2 — avatar upload and removal answer the §4.1 user; `PUT /api/me/pins` answers `{ pinnedGroupIds }`; the email link answers a small HTML page; accounts follow the mock's `[{ provider, connected, email, connectedAt }]` — backend.
- §10.1 — `2fa/verify` and `2fa/disable` answer `204`; enabling while on is `409` — backend.

v2.3 — file URLs.

- §8.1, §9 — every file and image `url` is signed and short-lived: `/api/files/{id}?exp=<epoch seconds>&sig=<HMAC-SHA256, base64url>`, valid 15 minutes. Clients use it exactly as given (`<img src>`, `<a href>`) and never build or parse it; a fresh one comes with every payload. `GET /api/files/{fileId}` accepts a valid signature or a bearer token with membership; a bad or expired signature without a token is `403`, `field: null` — backend, frontend (no change needed).

v2.4 — chat and socket sessions, fixed while building the backend.

- §8.2 — `limit` defaults to 50 and is capped at 100 (the envelope's `size` says what was used); a `before` id that is not a message of this group is `400 field: "before"`, a non-numeric `limit` `400 field: "limit"` — backend, frontend.
- §8.3 — the socket signs in on the STOMP `CONNECT` frame with the header `Authorization: Bearer <accessToken>` (a browser cannot set headers on the WebSocket upgrade); a missing or bad token gets an `ERROR` frame "Sign in to continue." — backend, frontend.
- §8.3 — a refused SEND is answered on `/user/queue/errors` (that session only) with `{ message, field, code?, status, clientId }`; a rejected SUBSCRIBE, or a SEND to anything but `/app/groups/{id}/messages`, gets an `ERROR` frame — backend, frontend.
- §8.3 — a SEND repeated with the same `clientId` stores one message and broadcasts it again; an attachment (`fileId`) is a `CHAT` file the sender uploaded to this group and has not sent yet, else `400 field: "file"`; `mentions` keeps group members (and `everyone` from the owner or a leader), other ids are dropped — backend, frontend.
- §8.3 — someone who leaves or is removed stops receiving that group's topics at once, without reconnecting — backend.
- §8.3 — a socket lives no longer than its token: the first SUBSCRIBE or SEND after the token's `exp` gets an `ERROR` frame ("Your session has expired. Sign in again.") and the socket closes; the client refreshes and reconnects — backend, frontend.
- §8.3, §4.2, §10.1 — ending every session (password change or reset, turning 2FA off, account deletion) also closes that user's open sockets at once with an `ERROR` frame "Your session has ended. Sign in again." Turning 2FA off now ends every session, like a password change — backend, frontend.

v2.5 — tasks.

- §6.3 — `/topic/groups/{id}/tasks` frames are `{ "action": "CREATED" | "UPDATED" | "DELETED", "id", "groupId" }`, not the task: deadlines are private per viewer (§6.2), so the board reloads `GET /api/groups/{id}/tasks` on a frame — backend, frontend.
- §6.2 — reopening a task whose assignee is at the 10-open cap is `409 field: "assigneeId"`, like re-assigning; a refused `status` change is `403 field: "status"`; an unknown key in the PATCH is `400` with that key as `field` — backend, frontend.
- §6.3 — `GET /api/me/tasks` covers the groups the user is still in; `POST` answers `201`; `DELETE` answers `{ id }` — backend, frontend.

v2.6 — connections.

- §7 — every "already" case of `POST /requests` is `409 field: "status"`: already connected ("You are already connected"), already requested ("Request already sent"), and the contract's case, they requested you ("…accept it instead"). Yourself or no `userId` is `400 field: "userId"`; an unknown or deleted user `404 field: "userId"` — backend, frontend.
- §7 — `POST /requests` answers `201` with the request; `accept` answers the new connection row; `decline` and cancel answer `{ id }`; `DELETE /api/me/connections/{userId}` answers `{ userId }` and is `404 field: "userId"` when not connected — backend, frontend.
- §7 — accepting or declining your own outgoing request, or cancelling an incoming one, is `403 field: "id"`; a request between two other people is `404 field: "id"`, like one that does not exist — backend, frontend.
- §7 — lists: connections newest first, requests oldest first; deleted accounts are left out — backend, frontend.

v2.7 — notifications.

- §4.3 — new settings key `timeZone` (IANA name, default `"UTC"`); quiet hours are read in that zone. The client sends `Intl.DateTimeFormat().resolvedOptions().timeZone` with `PATCH /api/me/settings` when it differs; an unknown zone is `400 field: "timeZone"` — backend, frontend.
- §10.3 — `GET /api/me/notifications` is a plain array, newest first, of delivered rows only (a held row appears when it is released); `POST /read` and `DELETE /{id}` answer the list as it then stands; `DELETE` of an id that is not yours is `404 field: "id"`; unknown ids in `/read` are ignored — backend, frontend.
- §10.3 — `/user/queue/notifications` carries the §10.3 object, pushed when a row is created, when a `MESSAGES` row is bumped, and when a held row is released — backend, frontend.

v2.8 — chat notifications.

- §10.3 — `MESSAGES` is decided per recipient: a message that does not mention you (by id, `everyone` or a reply to you) bumps your `MESSAGES` row; one that does gives you a `MENTION` row instead, never both — backend, frontend.

v2.9 — Google sign-in, GDPR, support, tutor and seed details, fixed while building the backend.

- §3.2 — the Google callback's `?error=` codes are `INVALID_INTENT`, `NOT_CONFIGURED`, `NOT_SIGNED_IN`, `EXPIRED_STATE`, `CANCELLED`, `GOOGLE_FAILED`, `EMAIL_UNVERIFIED`, `ALREADY_LINKED`; every link outcome adds `intent=link`, and a link sets no new cookie — backend, frontend.
- §3.2 — an account with 2FA gets no cookie from the Google callback: the redirect carries `?challengeId=…` and the client finishes with `POST /api/auth/login/2fa` — backend, frontend.
- §3.2 — Google sign-in matching: a linked Google account signs in its user; else a verified email of an existing account links it and signs in; else a Google-only account is created. The cookie lasts for the browser session — backend, frontend.
- §10.2 — `POST /api/me/deletion-code` answers `{ "sentTo": "<email>" }`; the export's keys are `user, settings, connectedAccounts, groups, tasks, connections, connectionRequests, messages, files, exportedAt` — backend, frontend.
- §10.4 — support is `multipart/form-data`: `category` (`Bug`, `Account`, `Something else`), `message` (1–500 characters), up to 5 `attachments` (PNG, JPG or WebP, 5 MB each); `201 { ticketId, category, message, attachmentNames, createdAt }`; the team email goes to `MAIL_FROM` with Reply-To set to the reporter — backend, frontend.
- §11.1 — the thread uses §8.1 messages plus `sources` and `stopped`; the tutor's author is `{ "id": "ai-tutor", "name": "AI Tutor", "kind": "AI" }`; a question is 1–4000 characters (`400 field: "content"`) — backend, frontend.
- §11.2 — when the AI service is unreachable or fails before streaming, the answer is still `200 text/event-stream` with one `error` event and the stream closes; the question is not stored. 403 for non-members and the AI service's 429 / 4xx stay as they are — backend, frontend.
- §0.3 — new variables `SPRING_PROFILES_ACTIVE` and `SEED_PASSWORD` (backend, dev and demo only): the demo seed runs only under the `dev` or `demo` profile with `SEED_PASSWORD` set, never by default — backend, devops.

v3.0 — the AI tutor is dropped, three plans instead of four, and the pieces the integration was missing (25 Nov 2026).

- §0 — no AI service, no `ai/` folder, no `AI_*` / `LLM_*` / `EMBEDDING_MODEL` / `BACKEND_INTERNAL_URL` variables; compose serves the app at `https://localhost:8443`, the status page at `:8444` and the mailbox at `:8445`; `VITE_API_URL` is empty everywhere (Vite proxies `/api` and `/ws` in dev) — everyone.
- §3.2 — `/refresh` without a cookie is `204`, so a first visit leaves no red line in the console — backend, frontend.
- §3.2 — the endpoints that take a password or a code are limited to 30 requests per minute per IP: `429 RATE_LIMITED` — backend, frontend.
- §5.2, §5.3 — `GET /api/groups/{id}`; `cover` in create and PATCH is one of the stock paths — backend, frontend.
- §8.1 — there is no `AI` author kind any more — backend, frontend.
- §8.3 — STOMP heart-beats every 10 s both ways, so a dead connection goes offline — backend, frontend.
- §10.3 — new types `TASK_DELETED`, `FILE_REMOVED`, `MEMBER_LEFT`; an Everyone task notifies every other member; `GET` answers at most 100 rows — backend, frontend.
- §11 — removed — everyone.

v3.1 — four pieces dropped before anybody built them, and small corrections (25 Nov 2026).

- §4.1, §4.2 — no `location`, no `bannerUrl`, no banner endpoints: every profile shows the client's default banner — backend, frontend.
- §5.2, §5.3 — no cover upload: a cover is one of the six stock pictures — backend, frontend.
- §4.1, §7 — connection and request rows carry no `email`: the Connections search is by name — backend, frontend.
- §3.4 — a password is at most 72 bytes, `400` on that field when longer — backend, frontend.
- §1.6 — a value the database cannot store (a zero character, an impossible year) is `400`, `field: null` — backend.
- §1.5, §5.4, §8.1 — text only: the `system` message type, `connection` on join requests and `replyTo` were missing from the tables and examples — nobody.

---

## 0. Stack, repository layout, services

### 0.1 One folder per person — no shared files

```
halaqa/
├── docker-compose.yml        devops    one command: docker compose up --build
├── docker-compose.dev.yml    devops    opens the ports for development
├── .env.example              devops    every variable in §0.3, no values
├── .gitattributes            devops    keeps shell scripts on LF endings
├── deploy/                   devops    Caddyfile, status page, backup and restore scripts
├── frontend/                 frontend  the React app
│   ├── Dockerfile            devops    npm ci && vite build → static files in nginx
│   ├── nginx.conf            devops
│   ├── .dockerignore         devops
│   └── src/…
├── backend/                  backend   Spring Boot
│   ├── Dockerfile            backend
│   └── halaqa-backend/src/main/java/com/halaqa/halaqabackend/…
├── docs/                     HALAQA-API-CONTRACT.md (this file), readme-frontend.md,
│                             readme-backend.md, readme-devops.md, and test-report.md
└── README.md                 Amer      subject chapter VI, assembled from docs/
```

**Rule:** a branch touches only its own files. `frontend/` (except the three Docker files)
is branch `frontend`, `backend/` is branch `backend`, the root compose files, `deploy/`,
`.env.example`, `.gitattributes`, `.gitignore` and the three Docker files in `frontend/` are
branch `devops`. Amer works on branch `frontend-amer` and only in the files that plan names.
A change that needs someone else's file is a message in the group chat, never a commit into
it. That is what makes the branches merge without a conflict.

### 0.2 Services

| Service | Image / runtime | Port (inside) | Reached at (dev) | Reached at (compose) |
|---------|-----------------|---------------|------------------|----------------------|
| `db` | `postgres:16-alpine` | 5432 | `localhost:5432` | `db:5432` |
| `backend` | `backend/Dockerfile` (Java 21) | 8080 | `http://localhost:8080` | `backend:8080` |
| `frontend` | `frontend/Dockerfile` (static build) | 80 | Vite dev `http://localhost:5173` | `frontend:80` |
| `caddy` | `caddy:2-alpine` with `deploy/Caddyfile` | 8443 · 8444 · 8445 | — | `https://localhost:8443` (app) · `:8444` (status) · `:8445` (mailbox) |
| `mailpit` | `axllent/mailpit` | 8025 UI / 1025 SMTP | `http://localhost:8025` | `mailpit:1025` |
| `status` | `twinproduction/gatus` with `deploy/status.yaml` | 8080 | — | `status:8080` |
| `backup` | `postgres:16-alpine` with `deploy/backup.sh` | — | — | writes `./backups` |

Caddy publishes the only ports in compose, all HTTPS (`tls internal`). `https://localhost:8443`
serves the frontend build and proxies `/api/*` and `/ws` to `backend:8080`: one origin, so the
refresh cookie needs no cross-site rules. Port 8443 and not 443, because a machine where you
are not admin may refuse ports below 1024.

In development `docker compose -f docker-compose.yml -f docker-compose.dev.yml up db backend mailpit`
runs the server side and Vite (5173) proxies `/api` and `/ws` to it, so the browser still sees one
origin, `http://localhost:5173`, and every relative URL the server hands out works as given.

One database, `halaqa`, managed by Flyway.

### 0.3 Environment variables — the only names

Root `.env.example` lists every variable a person fills in; `docker-compose.yml` passes each
service its subset and sets the fixed ones itself. A service reads nothing that is not in this
table.

| Variable | Read by | Meaning |
|----------|---------|---------|
| `POSTGRES_USER`, `POSTGRES_PASSWORD` | db, backend, backup | the database role |
| `DATABASE_URL` | backend | fixed in compose: `jdbc:postgresql://db:5432/halaqa` |
| `JWT_SECRET` | backend | HS256 key, ≥ 32 bytes |
| `JWT_ACCESS_TTL_SECONDS` | backend | `3600` (§3.3 `expiresIn`) |
| `TOTP_ENC_KEY` | backend | 32 bytes, base64; AES-GCM key for stored 2FA secrets (§10.1) |
| `FRONTEND_URL` | backend, caddy | the one browser origin: CORS, WebSocket origin, links in emails, Caddy's site address. `https://localhost:8443` in compose, `http://localhost:5173` in dev; no trailing slash |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | backend | OAuth (§3.2); empty turns the button into the `NOT_CONFIGURED` error |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD`, `SMTP_AUTH`, `MAIL_FROM` | backend | every email; `mailpit` / `1025` / empty / empty / `false` in compose; Gmail: `smtp.gmail.com` / `587` / address / app password / `true` |
| `FILE_STORAGE_DIR` | backend | fixed in compose: `/data/files`, a volume |
| `SPRING_PROFILES_ACTIVE`, `SEED_PASSWORD` | backend | under the `dev` or `demo` profile with `SEED_PASSWORD` set, an empty database gets the mockup's demo data and every demo account signs in with that password. With no such profile the seed never runs |
| `BACKUP_EVERY_SECONDS`, `BACKUP_KEEP` | backup | how often a backup runs (`86400`) and how many are kept (`7`) |
| `VITE_API_URL` | frontend (build time) | empty: same origin. Set only to call a backend on another host |

### 0.4 The nine conflicts v1 resolved (kept for the record)

| # | Was | Now |
|---|-----|-----|
| 1 | Messages carried `sender: "Omar Farooq"` — a display string | Every message carries an `author` **object** with an `id` |
| 2 | Tasks carried `assignee: "Alex Chen"` — a display string | Every task carries an `assignee` **object** with an `id`, or `null` |
| 3 | Connection status read from a local array during render | Every person payload carries a `connection` object |
| 4 | Connections endpoints existed only in a mock comment | §7, fully specified |
| 5 | No REST endpoint for message history | `GET /api/groups/{id}/messages`, §8 |
| 6 | Task create/update/delete existed only as React state | §6.3 |
| 7 | Group files panel had no backend at all | §9 |
| 8 | `/api/auth/*` was never written down | §4 |
| 9 | `linkAccount` had no route; join-request calls dropped `groupId` | §5.4, §6.4 |

---

## 1. Ground rules

**1.0 — One HTTP client.** `src/services/api.js` (Run 43): base URL from
`VITE_API_URL`, JSON both ways, `credentials: 'include'` for the httpOnly cookie,
and every non-2xx becomes an `Error` with `.status`, `.code` and `.field` from the
body — the shape every form already handles. A mock function is swapped by
replacing its body with one `api.*` call; nothing else changes.

**1.1 — IDs are opaque strings.**
The mocks use readable ids (`u-alex`, `algo-401`). The real server will send UUIDs
(`b2c4…`). Both are just strings. **The frontend never parses, splits, prefixes or
constructs an id**, and never assumes one is readable. A group's URL is
`/groups/{id}` whatever the id looks like. Uniqueness is the server's primary
key, not a frontend rule, so two groups with the same name never collide (N-24);
the mock mints `crypto.randomUUID()` for the same reason.

**1.2 — A person is always an object, never a string.**
Anywhere a human appears in a payload — message author, task assignee, group leader,
member row, join requester, connection — it is §2.1's `Person` shape. This is the
single most common way the two halves drift.

**1.3 — No display formatting in a payload.**
Send `sizeBytes: 1468006`, not `"1.4 MB"`. Send `dueAt: "2026-09-15T21:00:00Z"`, not
`"Tomorrow"`, and never a `isDueToday` boolean. The frontend formats through
`utils/formatTime.js`, which owns the 12h/24h preference. A formatted string from the
server renders wrong in one of the two modes.

**1.4 — Timestamps are ISO-8601 UTC with a `Z`.**
`2026-09-14T10:14:00Z`. No offsets, no epoch millis, no local times.

**1.5 — Enums are sent exactly as written here, casing included.**

| Enum | Values |
|------|--------|
| Role | `OWNER` · `LEADER` · `MEMBER` — one `OWNER` per group (§2.3) |
| Task status | `IN_PROGRESS` · `DONE` (there is deliberately no `TODO` and no `completed` boolean) |
| Presence | `ONLINE` · `IDLE` · `DND` · `INVISIBLE` · `OFFLINE` — see §4.1 for who receives which |
| Connection status | `NONE` · `PENDING_OUT` · `PENDING_IN` · `CONNECTED` |
| Message type | `text` · `file` · `image` · `system` (written by the server only, §8.1) |
| Author kind | `USER` |
| Group type | `Study Group` · `Project Team` · `Exam Prep` · `Community` |
| Membership type | `Open to Join` · `Request to Join` |
| Messages mode | `all` · `mentions` · `off` |
| Time format | `12h` · `24h` |

The `All Types` / `All Access` / `All Categories` options are **client-side filter
labels only**. They are never sent and never stored — the client omits the query
parameter instead.

**1.6 — Every error has a message and a field.**

```json
{ "message": "This group is full — 12 of 12 seats taken.", "field": "capacity" }
```

`field` is `null` for errors that belong to no input. An error may also carry `code`, a
stable machine-readable reason (`EMAIL_TAKEN`, `INVALID_CODE`, `RATE_LIMITED`, …); it is
omitted when there is none. A value the database cannot store (a zero character, an
impossible year) is `400` with `field: null`. The frontend attaches the
message to that input. Field names in use (non-exhaustive): `name`, `category`, `type`,
`membershipType`, `maxMembers`, `capacity`, `email`, `password`, `currentPassword`,
`newPassword`, `confirmPassword`, `totpCode`, `emailCode`, `title`, `assigneeId`,
`dueAt`, `content`, `file`, `id`, `role`, `mentions`, `status`, `userId`, `code`.

**1.7 — Collections that can grow are wrapped; fixed-size ones are bare arrays.**

```json
{ "items": [ … ], "page": 0, "size": 20, "total": 137 }
```

Wrapped: `GET /api/groups` (Explore), `GET /api/groups/{id}/messages`.
Bare array: everything else. Pagination on Explore is the last third of the Advanced
search minor — ship the envelope from day one so adding pages later touches no
component.

**1.8 — Authorization is enforced server-side, always.**
The UI hides a leader-only control; that is not the same as preventing the call.
Every leader-only endpoint returns **403** for a member.

---

## 2. Shared shapes

### 2.1 Person

Embedded in every payload that shows a human.

```json
{
  "id": "u-omar",
  "name": "Omar Farooq",
  "initials": "OF",
  "avatarUrl": null,
  "deleted": false
}
```

- `initials` is computed server-side so every client shows the same fallback badge.
- `avatarUrl` is `null` when there is no avatar. The client renders initials.
- **`deleted: true`** → a soft-deleted account. `name` is `"Deleted account"`,
  `avatarUrl` is `null`. **Never omit the person object for a deleted user** — every
  message they wrote would crash the transcript.

### 2.2 Connection

Carried on every payload that could show a Connect button: `GET /api/users/{id}`,
group member rows, connection lists, join requests.

```json
{ "status": "PENDING_IN", "requestId": "cr-4" }
```

- `requestId` is non-null only for `PENDING_IN` and `PENDING_OUT` — accept, decline
  and cancel all address the request, not the user.
- For the current user's own record: `{ "status": "NONE", "requestId": null }`.

This exists so `ConnectButton` can render synchronously from the profile payload
instead of firing a second request per card.

### 2.3 Membership

Carried on every group object.

```json
{ "role": "LEADER", "joined": true }
```

`role` is `OWNER`, `LEADER` or `MEMBER`, and `null` when `joined` is `false`.
**Every screen reads `group.membership.role`.** No component checks a name or a
display string, ever.

**Owner (N-15).** Exactly one `OWNER` per group: the creator, until
`POST /api/groups/{id}/transfer-ownership`. The owner can do everything a leader
can. Owner-only: delete the group, transfer ownership, change `membershipType`,
promote to / demote from `LEADER`, remove a leader. Owner and leaders: edit
details, manage join requests, remove members, every task action in §6.2 (OWNER
counts as LEADER there). Nobody removes, demotes or kicks the owner: those return
**403** with `field: "role"` even for a leader. The frontend table is
`utils/groupPermissions.js` (`canGroup(role, action)`).

---

## 3. Auth — `/api/auth`

### 3.1 The three questions, answered

- **The token field is `token`.** Not `accessToken`.
- **Session restore is a httpOnly refresh cookie.** On boot the client calls
  `POST /api/auth/refresh`; the access token lives **in memory only**, never in
  `localStorage`.
- **`POST /api/auth/password/forgot` always returns 200**, for known and unknown
  emails alike. Anything else lets an attacker enumerate accounts.

### 3.2 Endpoints

| Method | Path | Mock function | Notes |
|--------|------|---------------|-------|
| POST | `/api/auth/register` | `register({ name, email, password })` | validates the form's rules server-side, `409 field: "email"` `EMAIL_TAKEN` when the address has an account, then sends the code; the name, email and password hash wait in `pending_registrations` (with `expires_at`); the account exists once `/verify` passes, which creates the user and deletes that row, and the auth response carries the typed name. `register` answers `204`; a wrong or expired code on `/verify` is `400 field: "code"` with `code` `INVALID_CODE` / `EXPIRED_CODE` |
| POST | `/api/auth/verify/send` | `sendVerificationCode(email)` | 6-digit code, 10-minute expiry; `204` whether or not a sign-up is waiting; a 6th request within 10 minutes is `429 RATE_LIMITED` |
| POST | `/api/auth/verify` | `verifyCode(email, code)` | → auth response |
| POST | `/api/auth/login` | `login(email, password, rememberMe)` | `{ email, password, rememberMe }` → auth response, or `{ twoFactorRequired: true, challengeId }`; a wrong email or password is `400 field: "password"`, `code: "INVALID_CREDENTIALS"`. `rememberMe: true` sets the refresh cookie for 30 days, otherwise for the browser session |
| POST | `/api/auth/login/2fa` | `loginTwoFactor(challengeId, code)` | `{ challengeId, code }` — code is a TOTP **or** a recovery code (single use); `400 field: "code"`, `410 EXPIRED_CHALLENGE` sends the user back to sign-in |
| POST | `/api/auth/refresh` | — | reads the httpOnly cookie → auth response; no cookie at all is `204` with no body (nobody is signed in), an expired or already used one is `401` |
| POST | `/api/auth/logout` | `logout()` | clears the cookie, bumps nothing; `204` |
| POST | `/api/auth/password/forgot` | `requestPasswordReset(email)` | **always 200** |
| POST | `/api/auth/password/verify` | `verifyResetCode(email, code)` | → `{ resetToken }` |
| POST | `/api/auth/password/reset` | `resetPassword(resetToken, newPassword)` | bumps `tokenVersion`. **Mock:** accepts any token and changes nothing; the password stays `123` |
| GET | `/api/auth/oauth/google/authorize` | — | `?intent=login\|link` → 302 to Google. Subject IV.3 Minor "OAuth 2.0 (Google, GitHub, 42…)": Google is the one provider. **Mock:** the button signs in at once as the seeded account, no round trip |
| GET | `/api/auth/oauth/google/callback` | — | signs in or links the account, sets the refresh cookie, then `302` to `FRONTEND_URL/auth/callback` (or `FRONTEND_URL/auth/callback?error=…`); the client then calls `POST /api/auth/refresh` for the auth response |

**Rate limit.** `login`, `login/2fa`, `register`, `verify`, `verify/send` and the three
`password/*` endpoints answer `429`, `code: "RATE_LIMITED"`, `field: null` after 30 requests
in one minute from the same IP. `refresh`, `logout` and the Google routes are not limited.

**Refresh is single use.** Every `/refresh` swaps the cookie; presenting a swapped one ends
every session of that user. One exception: for 30 seconds after the swap, while a newer token
of the same sign-in is still live, the old cookie gets a new one instead. A page reloaded before
the answer arrived never stored the new cookie and sends the old one again. The client sends
one refresh at a time across its tabs (a Web Lock), never two in parallel.

**The Google callback's redirect.** `FRONTEND_URL/auth/callback` plus at most these:

- nothing — signed in; the refresh cookie lasts for the browser session. Call `/refresh`.
- `?challengeId=…` — the account has 2FA; no cookie yet. Finish with `POST /api/auth/login/2fa`.
- `?intent=link` — the Google account is now linked to the signed-in user; no new cookie.
- `?error=CODE` (plus `&intent=link` when linking failed), `CODE` one of: `INVALID_INTENT`,
  `NOT_CONFIGURED` (no Google credentials on the server), `NOT_SIGNED_IN` (link without a
  session), `EXPIRED_STATE` (state missing, used or older than 10 minutes), `CANCELLED`
  (the user said no at Google), `GOOGLE_FAILED`, `EMAIL_UNVERIFIED`, `ALREADY_LINKED`
  (this Google account belongs to another user, or this user has another one linked).

Matching on sign-in: a linked Google account signs in its user; else a **verified** Google
email that matches an existing account links to it and signs in; else a Google-only
account is created (`hasPassword: false`). An unverified email with no link is
`EMAIL_UNVERIFIED`.

### 3.3 Auth response

Returned by register-verify, login, 2FA and refresh (`user` is §4.1):

```json
{
  "token": "eyJhbGci…",
  "expiresIn": 3600,
  "user": { … §4.1 … }
}
```

The refresh token is set as a httpOnly, Secure, SameSite=Lax cookie and never appears
in a body.

### 3.4 Password rules — one function, three screens

At least **8 characters, one lowercase, one uppercase, one number, one symbol**, and at most
**72 bytes** (the limit of BCrypt: 72 plain characters, fewer with accents or emojis).
Sign-up, reset and Settings all validate through the same rule, and the server
mirrors it exactly. A password the client accepts and the server rejects is a bug on
the server's side of this contract.

---

## 4. Current user and profile — `/api/me`

### 4.1 User

```json
{
  "id": "u-alex",
  "name": "Alex Chen",
  "initials": "AC",
  "avatarUrl": null,
  "deleted": false,

  "email": "alex@example.edu",
  "tagline": "CS senior · systems and compilers",
  "bio": "…",
  "university": "…",
  "major": "…",
  "year": "Senior",
  "skills": ["Java", "React"],
  "interests": ["Distributed systems"],
  "goals": ["Master distributed systems concepts"],
  "links": [{ "label": "GitHub", "url": "https://…" }],

  "hasPassword": true,
  "twoFactorEnabled": false,
  "presence": "ONLINE",
  "pinnedGroupIds": ["algo-401"],
  "pendingEmail": null,
  "createdAt": "2026-01-11T09:00:00Z"
}
```

`pinnedGroupIds` (N-25) are bookmarks, not membership: any group may be pinned,
joined or not, at most 2, in pin order (stored in `user_pins`, one row per pin,
`position` 0..1). `GET /api/users/{id}` omits it. A deleted
group drops out of the list server-side; leaving a group does not. There is no
`membership.pinned` — an unjoined group has no membership row to put it on.

`hasPassword: false` is a Google-only account: Settings shows "Set a password"
instead of "Change password", and the deletion challenge ladder (§10.2) starts one
rung lower.

`GET /api/users/{id}` returns the same shape **minus `email`**, **minus**
`hasPassword`, `twoFactorEnabled` and `pendingEmail`, and **plus** `connection` (§2.2).
A deleted account answers `404`.
**Email (SET-08):** `email` is present when the viewer is a `CONNECTED`
connection of that user, or when that user's `showEmail` setting is true; the
server decides per viewer, the client only renders what arrives.

`goals`, `interests` and `skills` are plain string arrays, capped by the shared
limits (goal 60 chars, 10 goals). There is no `projects` field: the profile
shows skills and interests only (N-27).

**There is no user search.** No `GET /api/users?q=` exists; people are met in a
group roster or on a profile and connected from there. The Connections page's
search box filters the rows it already has, by name, client-side (CONN-02).

### 4.2 Endpoints

| Method | Path | Mock function |
|--------|------|---------------|
| GET | `/api/me` | `getCurrentUser()` |
| GET | `/api/users/{id}` | `getUserById(id)` |
| PATCH | `/api/me` | `updateProfile(updates)` |
| POST | `/api/me/avatar` | `uploadAvatar(file)` — multipart field `file`, ≤ 2 MB, png/jpg/webp (checked by content) → the §4.1 user with the new `avatarUrl` (`/api/avatars/{name}`, public, immutable) |
| DELETE | `/api/me/avatar` | `removeAvatar()` → the §4.1 user |
| GET | `/api/me/settings` | `getSettings()` |
| PATCH | `/api/me/settings` | `updateSettings(partial)` — **partial merge** |
| POST | `/api/me/password` | `changePassword({ currentPassword, newPassword, confirmPassword })` |
| POST | `/api/me/password/set` | `setPassword({ newPassword, confirmPassword })` — requires re-auth: the access token's `auth_time` claim (the last real sign-in: password, 2FA or Google; `/refresh` copies it unchanged) is within the last 10 minutes, else **403** `field: "currentPassword"` |
| POST | `/api/me/email` | `requestEmailChange(newEmail)` — `{ email }` → `202 { pendingEmail }`; mails a confirmation link to the **new** address; `email` changes only when it is clicked (`GET /api/me/email/confirm?token=`, opened in a browser, answers a small HTML page), and `pendingEmail` rides on the user until then. `400 field: "email"` for the current address. **Mock:** sets `pendingEmail`, never confirms |
| GET | `/api/me/accounts` | `getConnectedAccounts()` — Google only: `[{ provider: "google", connected, email, connectedAt }]` |
| DELETE | `/api/me/accounts/{provider}` | `unlinkAccount(provider)` → the same list; `400 field: "provider"` when it is the only way to sign in |
| PUT | `/api/me/pins` | `{ groupIds }` — replaces `pinnedGroupIds` → `{ pinnedGroupIds }`; more than 2 or a repeat is `400 field: "groupIds"`, an unknown group `404`; today `utils/pins.js` + `localStorage halaqa_pinned_groups`, which becomes the cache |

**`linkAccount(provider)` is not a POST.** It is a browser redirect to
`GET /api/auth/oauth/google/authorize?intent=link`. The mock resolves immediately;
the real client navigates.

`PATCH /api/me/settings` takes **only the keys that changed**. Sending the whole blob
races two fast toggles and one loses.

`POST /api/me/password` bumps `tokenVersion`, invalidating **every session, this
one included** (SET-09, author's decision). It returns `204`; the client shows its
toast, clears the session and goes to `/login`.

### 4.3 Settings

Serve exactly these keys, no more:

```json
{
  "theme": "light",
  "timeFormat": "12h",

  "messagesMode": "mentions",
  "messages_inApp": true,      "messages_email": true,
  "taskAssigned_inApp": true,  "taskAssigned_email": true,
  "taskDue_inApp": true,       "taskDue_email": true,
  "taskUpdates_inApp": true,   "taskUpdates_email": false,
  "groupActivity_inApp": true, "groupActivity_email": false,
  "joinRequests_inApp": true,  "joinRequests_email": true,
  "connections_inApp": true,   "connections_email": true,

  "pauseUntil": null,
  "pauseDuration": "30m",
  "pauseCustom": "01:00",
  "quietHoursEnabled": false,
  "quietHoursStart": "22:00",
  "quietHoursEnd": "07:00",
  "timeZone": "UTC",

  "presence": "ONLINE",
  "showEmail": false,

  "twoFactorEnabled": false
}
```

- `pauseDuration`: `30m` · `1h` · `4h` · `tomorrow` · `custom`. When `custom`, the
  length is in `pauseCustom` as `"HH:MM"`, **never above `23:59`** — validate
  server-side.
- `pauseUntil` is the ISO instant checked at delivery time.
- `timeZone` is an IANA zone name (`"Europe/Paris"`); `quietHoursStart` / `quietHoursEnd`
  are wall-clock times in it. The client sends the browser's zone when it differs from
  the stored one. An unknown zone is **400** `field: "timeZone"`.
- There is no `groupInvites_*` pair any more: invites are not a feature (Run 45).
  The seven switch rows map onto notification types in §10.3.
- `timeFormat` is display only. **Every timestamp you send stays an ISO instant.**
- There is no `discoverable` key. It was deleted.
- `presence` is stored once, on the user (§4.1); settings returns it and `PATCH` may
  change it.
- `twoFactorEnabled` is read-only here: it changes only through §10.1. A `PATCH` that
  sends it is **400** with `field: "twoFactorEnabled"`.

---

## 5. Groups — `/api/groups`

### 5.1 Group

**One shape for both lists.** `GET /api/me/groups` and `GET /api/groups` return the
same object; only `membership` differs. The mock holds one catalog and derives the
user's list from it; `getGroupById()` is a plain lookup.

```json
{
  "id": "algo-401",
  "name": "Algorithms study group",
  "course": "",
  "category": "Computer Science",
  "type": "Study Group",
  "membershipType": "Request to Join",

  "members": 8,
  "maxMembers": 12,
  "membership": { "role": "LEADER", "joined": true },

  "leader": { "id": "u-alex", "name": "Alex Chen", "initials": "AC", "avatarUrl": null, "deleted": false },

  "description": "…",
  "tags": ["graphs", "dp"],
  "cover": "/assets/group-algorithms.webp",
  "initials": "AS",
  "accent": "violet",

  "pendingRequests": 1,
  "pendingRequest": false,

  "createdAt": "2026-02-03T12:00:00Z",
  "lastActiveAt": "2026-09-21T18:40:00Z"
}
```

- `lastActiveAt` is the newest message, task change or file in the group; the
  `active` sort orders by it and `newest` by `createdAt` (Run 42, LIST-10).
- `category`, `type` and `membershipType` are closed lists the two sides must
  share (LIST-12): categories `Business` · `Computer Science` · `Data Science` ·
  `Design` · `Information Systems` · `Mathematics` · `Software Engineering` ·
  `Other`; types `Community` · `Exam Prep` · `Project Team` · `Study Group`;
  membership `Open to Join` · `Request to Join`. The frontend keeps them in
  `data/groups.js`; a value outside the list is `400 field: "category"` etc.

- **`course` is `""` when the user left it blank.** Do not substitute `"CS101"`. The
  card then shows no badge and initials come from the group name.
- `accent` is an enum name (`violet` · `sky` · `amber` · `rose`), **not** a CSS
  variable or a hex value. The client maps it through `CATEGORY_ACCENTS`.
- There is no `progress` field (N-26): Home shows a calendar built from
  `GET /api/me/tasks` instead of per-group progress.
- `pendingRequests` is `0` for members; only a leader sees a real count.
- `pendingRequest` is `true` when the viewer has a pending join request for this group
  (§5.4), else `false`.
- `leader` is the current owner, a §2.1 Person. There is no `membersList`: the roster
  is `GET /api/groups/{id}/members`, **which is the source of truth for the count**.
- One `description` (the create / update field, §5.2); cards clamp it, the detail
  page shows it whole. There are no `shortDescription` / `fullBio` variants.
- No `pendingTasks` / `unreadMessages`: nothing renders them today. Add them with the
  feature that does.
- There is no `syllabus` field. It was deleted.
- There is no `nextMeeting` field — the mock's is a hardcoded label and nothing
  produces it.

### 5.2 Create and update

**Required:** `name` (≥ 3 chars), `category`, `type`, `membershipType`,
`maxMembers` (2–50).
**Optional:** `course`, `description`, `tags`, `cover`.

The client sends optional fields exactly as the user left them — empty string, empty
array. It invents nothing. If a field needs a default, apply it server-side.

**Covers.** `cover` is one of the six stock paths (`/assets/group-*.webp`, the list in the
frontend's `data/groups.js`); anything else is `400 field: "cover"`. An empty one becomes the
server's default cover.

**Names are not unique (GEN-07).** Groups are identified by `id`; two "CS401 Study"
groups from different people are legitimate and cards show course and leader to
tell them apart. Create refuses only an exact, case-insensitive duplicate of a
name the creator already **leads**: `400`, `field: "name"`, "You already lead a
group with this name". Rename on update is not checked.

### 5.3 Endpoints

| Method | Path | Notes |
|--------|------|-------|
| GET | `/api/me/groups?sort=&dir=` | `sort`: `recent` · `name` · `members` |
| GET | `/api/groups?search=&category=&type=&access=&sort=&dir=&page=&size=` | `sort`: `relevant` · `active` · `name` · `members` · `newest`; **paged envelope** |
| GET | `/api/groups/{id}` | `getGroupById(id)` — one §5.1 group for any signed-in user, member or not; unknown id is `404 field: "id"` |
| POST | `/api/groups` | creator becomes `OWNER` |
| PATCH | `/api/groups/{id}` | owner and leaders; `membershipType` in the patch is owner-only (**403** `field: "membershipType"` for a leader) |
| DELETE | `/api/groups/{id}` | owner only (**403** for a leader) |
| POST | `/api/groups/{id}/transfer-ownership` | `transferOwnership(id, userId)` — owner only; `{ "userId" }` must be a current member. The target becomes `OWNER`, the caller `LEADER`; a system message is appended (§8.1) |
| POST | `/api/groups/{id}/join` | `joinGroup(id)` — open groups only, joins as `MEMBER` at once; `409 field: "capacity"` when full, `409 field: "membershipType"` for a request group |
| POST | `/api/groups/{id}/leave` | any role. The **owner** must transfer ownership first (**409** `field: "role"` otherwise; the client asks for a successor in the Leave dialog and calls transfer, then leave). Succession (4.3) for a `LEADER`: nothing changes, the owner remains. The sole member leaving deletes the group. `DELETE /api/me` for an owner promotes the earliest-joined leader, else the earliest-joined member, to `OWNER`. |

`dir` is `asc` · `desc` on every sorted list.

**Non-members and the workspace (D-23):** `GET /api/groups/{id}/messages`,
`/tasks`, `/files` and `/members` return **403** for anyone whose membership is
not `joined` (never joined, left, request pending). The frontend never reaches
them: `/groups/{id}/workspace` for such a group is replaced by `/explore/{id}`
before any of these calls, and an id that matches no group shows "Group not
found" rather than a 404 page.

### 5.4 Members and join requests

| Method | Path | Mock function |
|--------|------|---------------|
| GET | `/api/groups/{id}/members` | `getGroupMembers(id)` |
| DELETE | `/api/groups/{id}/members/{userId}` | `removeMember(id, userId)` — owner and leaders remove a `MEMBER`; only the owner removes a `LEADER`; the owner cannot be removed (**403** `field: "role"`) |
| PATCH | `/api/groups/{id}/members/{userId}` | `changeMemberRole(id, userId, role)` — `{ "role": "LEADER" | "MEMBER" }`, owner only; `OWNER` is never set here (**403** `field: "role"`), use transfer-ownership |
| GET | `/api/groups/{id}/join-requests` | `getJoinRequests(groupId)` — owner and leaders; **oldest first** (ascending `requestedAt`), the panel renders in the order received |
| POST | `/api/groups/{id}/join-requests` | `requestJoin(groupId)` — request groups; idempotent per user; `409 field: "capacity"` when full. The group object's `pendingRequest: true` (mock: `hasPendingRequest(id)`) drives the "Requested" button |
| POST | `/api/groups/{id}/join-requests/{rid}/approve` | `approveRequest(groupId, requestId)` |
| POST | `/api/groups/{id}/join-requests/{rid}/reject` | `rejectRequest(groupId, requestId)` |

`approveRequest` and `rejectRequest` take `(groupId, requestId)` — the path needs both.

Member row:

```json
{
  "user": { "id": "u-sara", "name": "Sara Haddad", "initials": "SH", "avatarUrl": null, "deleted": false },
  "role": "MEMBER",
  "joined": "2026-03-02T08:30:00Z",
  "presence": "ONLINE",
  "connection": { "status": "CONNECTED", "requestId": null }
}
```

**Presence (4.2, SET-07).** A user picks their own status in Settings → Privacy:
`ONLINE`, `IDLE`, `DND` or `INVISIBLE` (`PATCH /api/me/settings { presence }`). What
other people receive on a member row, message author or profile is `ONLINE`, `IDLE`,
`DND` or `OFFLINE`: a disconnected user and an `INVISIBLE` one both come back as
`OFFLINE`, and `INVISIBLE` is never sent to anyone but its owner. The old boolean
`showPresence` is gone. There is no `GET /users?ids=…` endpoint and no name-keyed
lookup — **the member row carries presence** (so do connection rows, §7, and the
profile, §4.1).

Join request:

```json
{
  "id": "jr-3",
  "groupId": "algo-401",
  "user": { … Person … },
  "tagline": "CS junior",
  "requestedAt": "2026-09-12T17:41:00Z",
  "connection": { "status": "NONE", "requestId": null }
}
```

Approving past capacity returns **409** with `field: "capacity"`, and **leaves the
request pending** rather than dropping it.
There is no "last leader" rule any more: the owner always remains, so a group can
have zero `LEADER` rows. Removing or demoting the owner returns **403** with
`field: "role"` (§2.3).

**System messages (WS-36).** Join (approve, open join), leave, kick and a
succession hand-over each append a `type: "system"` message to the group thread
(§8.1). The server writes them; the client never posts one.

---

## 6. Tasks

### 6.1 Task — conflict #2 resolved

```json
{
  "id": "t-14",
  "groupId": "algo-401",
  "groupName": "Algorithms study group",
  "title": "Write up the Bellman-Ford comparison",
  "assignee": { "id": "u-alex", "name": "Alex Chen", "initials": "AC", "avatarUrl": null, "deleted": false },
  "status": "IN_PROGRESS",
  "dueAt": "2026-09-16T21:00:00Z",
  "createdBy": { … Person … },
  "createdAt": "2026-09-10T11:02:00Z"
}
```

- **`assignee` is an object or `null`**, never a name string. `null` means
  **Everyone** (N-13): the task is every member's; any member may finish it and
  sees its deadline. `POST` / `PATCH` accept `assigneeId: null` for it.
- `groupName` is denormalized for the dashboard's cross-group feed.
- **No `isDueToday`.** The client derives it from `dueAt`.
- `dueAt` is **required** (N-04): `POST` and `PATCH` return **400** with `field: "dueAt"` when it is missing. The UI labels it "Deadline".
- `status` is `IN_PROGRESS` or `DONE`. A new task is always `IN_PROGRESS`.
- **Display order is the client's** (N-36, `sortTasks`): my tasks by `dueAt`, then Everyone tasks by `dueAt`, then other members' tasks by assignee name A–Z then `dueAt`; the API returns insertion order.

**The frontend permission check changes.** It is currently
`task.assignee !== currentUser.name`; it becomes
`task.assignee?.id === currentUser.id`.

### 6.2 Who may do what

"Leader" below means `OWNER` or `LEADER` (§2.3).

| Action | Who |
|--------|-----|
| Create a task | Leader |
| Change `title`, `dueAt`, `assignee` | Leader |
| Change `status` to `DONE` ("finish") | The assignee only — the leader included, but only for tasks assigned to them. Any member for an Everyone task |
| Change `status` back to `IN_PROGRESS` ("reopen") | Whoever may finish it (Run 43, TASK-05 — replaces the one-way rule) |
| Delete a task | Leader |

Anyone else gets **403**.

**Per-person cap (N-12).** A member may hold at most `TASKS_PER_PERSON_MAX`
(10) open tasks on one group's board; `DONE` tasks do not count and Everyone
tasks count against nobody. Creating or re-assigning past it returns **409**
with `field: "assigneeId"` and a message naming the member.

**Deadline visibility.** `GET /api/groups/{id}/tasks` returns `dueAt` on every task to
the leader, and only on the caller's own tasks to a member (`dueAt: null` on the rest).
The frontend hides it the same way; the server strip is what makes it private.

### 6.3 Endpoints — conflict #6 resolved

| Method | Path | Notes |
|--------|------|-------|
| GET | `/api/me/tasks` | every task assigned to me, plus every Everyone task, across all groups, upcoming first |
| GET | `/api/groups/{id}/tasks` | one board |
| POST | `/api/groups/{id}/tasks` | `{ title, assigneeId, dueAt }` — leader only |
| PATCH | `/api/groups/{id}/tasks/{taskId}` | `{ title?, assigneeId?, dueAt?, status? }` — per §6.2 |
| DELETE | `/api/groups/{id}/tasks/{taskId}` | leader only |

Write requests send **`assigneeId`** (a string). Responses return **`assignee`** (an
object). That asymmetry is deliberate and applies everywhere in this contract.

Every task write broadcasts on `/topic/groups/{id}/tasks` (§8.3) and emits a
notification (§10.3). The frame is `{ "action": "CREATED" | "UPDATED" | "DELETED", "id", "groupId" }`;
the board reloads `GET /api/groups/{id}/tasks`, which applies the deadline rule for the viewer.

---

## 7. Connections — conflict #4 resolved

Symmetric once accepted. Modelled from the current user's point of view.

```json
{
  "user": { … Person … },
  "tagline": "CS junior · ML",
  "presence": "ONLINE",
  "connectedAt": "2026-08-01T10:00:00Z"
}
```

Request:

```json
{
  "id": "cr-4",
  "user": { … Person … },
  "tagline": "…",
  "presence": "OFFLINE",
  "direction": "INCOMING",
  "requestedAt": "2026-09-11T14:20:00Z"
}
```

`presence` follows the §5.4 rule (what others see): the Connections page draws a
dot on every card, and there is no per-card lookup to get it any other way.

| Method | Path | Mock function |
|--------|------|---------------|
| GET | `/api/me/connections` | `getConnections()` |
| GET | `/api/me/connections/requests` | `getConnectionRequests()` → `{ incoming: [], outgoing: [] }` |
| POST | `/api/me/connections/requests` | `sendConnectionRequest(userId)` — body `{ "userId": "…" }` |
| POST | `/api/me/connections/requests/{rid}/accept` | `acceptConnectionRequest(rid)` |
| POST | `/api/me/connections/requests/{rid}/decline` | `declineConnectionRequest(rid)` |
| DELETE | `/api/me/connections/requests/{rid}` | `cancelConnectionRequest(rid)` — cancels my outgoing |
| DELETE | `/api/me/connections/{userId}` | `removeConnection(userId)` |

**Requesting someone who already requested you returns 409** with
`field: "status"`. The client then flips the button to Accept — it does not
auto-accept. Declining is silent: the other person is not told, and may ask again.

**There are no direct messages.** The subject's "basic chat system (send/receive
messages between users)" is satisfied by group chat. No DM thread model, no message
button on connection cards.

---

## 8. Chat — conflict #1 and #5 resolved

### 8.1 Message

```json
{
  "id": "m-91",
  "clientId": "c-8f2a1b",
  "groupId": "algo-401",
  "author": {
    "id": "u-omar", "name": "Omar Farooq", "initials": "OF",
    "avatarUrl": null, "deleted": false, "kind": "USER"
  },
  "time": "2026-09-14T10:14:00Z",
  "type": "text",
  "content": "Pushed the benchmark notes.",
  "mentions": ["u-alex"],
  "file": null,
  "image": null,
  "replyTo": null
}
```

- **`author` replaces `sender` and `avatar` entirely.**
- **`type: "system"`** is a server-authored line — `"Omar Farooq joined the group"`,
  `"… left the group"`, `"… was removed from the group"`, `"… is now the owner"`.
  `author` is `null`, `content` is the full sentence, and the client renders it
  centred with no avatar and nothing clickable. Never sent over `/app/…/messages`:
  a client that sends `type: "system"` gets **400** `field: "type"`.
- **`isUser` is gone.** The client derives it: `author.id === currentUser.id`.
- **`isAI` is gone.** `author.kind` is always `"USER"`; there is no AI author.
- `clientId` is generated by the client, echoed back by the server, and used to
  reconcile an optimistic send. `null` for messages the client did not send.
- **`replyTo`** (WS-11) is `{ "id": "m-88" }` or `null`. The client renders the quote
  from the message it already holds; a reply to a message outside the loaded page
  shows "Message unavailable" until that page loads.
- A `file` or `image` message has `content: ""` unless the sender typed a caption; the
  client renders the attachment bare (thumbnail or chip), never inside a text bubble.
- `mentions` is an array of **user ids**. The composer's `@` picker (N-19) writes
  `@Name` into `content` and sends the ids of the members whose `@Name` is still in
  the text; the server may re-derive and must persist them. The client highlights by
  id (`@Name` → chip that opens the profile), not by re-parsing text. Members of the
  group, plus the reserved id `everyone` for `@everyone` (counts as a mention of
  every member). **`everyone` is owner and leaders only**: the client offers it to
  nobody else, and the server answers `403 field: "mentions"` when a member sends
  it. A message that mentions the signed-in user — by id, through
  `everyone`, or by replying to their message — is highlighted in the thread and pushes a notification row when
  their `messagesMode` is `all` or `mentions` (§10.3).

`type: "file"`:

```json
"file": { "id": "f-12", "name": "hw4_shortest_paths.pdf", "sizeBytes": 1468006, "url": "/api/files/f-12" }
```

`type: "image"`:

```json
"image": { "id": "f-13", "url": "/api/files/f-13", "title": "whiteboard.png", "width": 1600, "height": 900 }
```

`url` here and in the Files panel is the signed, short-lived link of §9; use it as given.

**`sizeBytes` is a number.** The mock's `"1.4 MB"` display string is formatted
client-side from now on.

### 8.2 History

| Method | Path | Notes |
|--------|------|-------|
| GET | `/api/groups/{id}/messages?before=&limit=50` | newest-last, paged envelope; `before` is a message id. In the envelope `page` is `0`, `size` is `limit`, `total` is the group's message count |

Build this **before any socket**. A static list that loads correctly is far easier to
debug than a live one that sometimes does.

### 8.3 WebSocket — STOMP

Handshake authenticates with the same JWT. A subscription to a group the user is not
a member of is **rejected**, not silently ignored.

| Kind | Destination | Feeds |
|------|-------------|-------|
| SUB | `/topic/groups/{id}/messages` | transcript |
| SUB | `/topic/groups/{id}/tasks` | task board |
| SUB | `/topic/groups/{id}/presence` | presence dots — `{ userId, presence }` on every change; the client patches the roster row (MEM-03). Without it presence is the static seed |
| SUB | `/user/queue/notifications` | the bell, every screen |
| SUB | `/user/queue/errors` | refused SENDs, this session only (see below) |
| SEND | `/app/groups/{id}/messages` | `{ clientId, type, content, fileId?, mentions, replyToId }` — `mentions` is a string[] of user ids (§8.1), `replyToId` a message id or `null` |

**Signing in.** The `CONNECT` frame carries `Authorization: Bearer <accessToken>`, the same token as HTTP. No
token, a bad one or an expired one: `ERROR` frame. The socket lives no longer than that token: the first
SUBSCRIBE or SEND after its `exp` gets an `ERROR` frame and the socket closes, so the client refreshes and
reconnects before the token runs out (or on that error). When the user's sessions end (password change or
reset, 2FA turned off, account deleted), every open socket of theirs is closed at once with an `ERROR` frame
"Your session has ended. Sign in again."

**Errors.** A refused SEND comes back to the sending session only, on `/user/queue/errors`:
`{ "message", "field", "code"?, "status", "clientId" }` (`status` is what the REST call would have answered,
`clientId` names the optimistic bubble to fail). A SUBSCRIBE outside your groups, or a SEND to any destination
but `/app/groups/{id}/messages`, gets an `ERROR` frame.

**Heart-beats.** The server sends and expects one every 10 seconds (`heart-beat: 10000,10000`).
A client that goes silent (laptop closed, Wi-Fi gone) is dropped after about 30 seconds and its
presence becomes `OFFLINE`; closing the tab is immediate.

**Presence frames** are `{ "userId", "presence" }` with the value others see (§5.4): the chosen status while
connected, `OFFLINE` when the last tab closes or the user is `INVISIBLE`.

Group chat is text, file and image.

---

## 9. Files — conflict #7 resolved

The workspace Files panel is leader-managed: the owner and leaders add and remove, every
member opens and downloads.

```json
{
  "id": "f-12",
  "groupId": "algo-401",
  "name": "hw4_shortest_paths.pdf",
  "sizeBytes": 1468006,
  "contentType": "application/pdf",
  "url": "/api/files/f-12",
  "uploadedBy": { … Person … },
  "uploadedAt": "2026-09-12T09:15:00Z",
  "source": "PANEL"
}
```

`source`: `PANEL` (added by the leader) · `CHAT` (shared in the conversation). The
Files panel lists `PANEL` entries only (`GET /api/groups/{id}/files?source=PANEL` is
the default); a `CHAT` file is reached from its message. Only `PANEL` entries can be
removed from the panel.

| Method | Path | Notes |
|--------|------|-------|
| GET | `/api/groups/{id}/files` | any member |
| POST | `/api/groups/{id}/files` | multipart; form field `source` (`PANEL` · `CHAT`, default `PANEL`); leader only for `PANEL`, any member for `CHAT` |
| DELETE | `/api/groups/{id}/files/{fileId}` | leader only; a `CHAT` file is **400** `field: "id"` — it goes away with its message or group |
| GET | `/api/files/{fileId}` | serves the bytes — **access-controlled**: either a valid bearer token whose user is a member of the file's group, or the signature in the `url` the server handed out (`?exp=<epoch seconds>&sig=<HMAC-SHA256 of id and exp, base64url>`, valid **15 minutes**, so `<img src>` and `<a href>` work without a header). The `url` is short-lived and opaque: clients use it exactly as given and take a fresh one from the next payload. A bad or expired signature without a token is **403**, `field: null`. `Content-Disposition: inline` so a PDF previews in the tab; the client's Download link adds `download` (Run 43, FILE-02) |

Validate type and size server-side (N-38; the mock does it in `uploadFile`, the
frontend list is `FILE_EXTENSIONS` in `data/limits.js`): `.pdf .doc .docx .ppt .pptx
.xls .xlsx .csv .txt .md .rtf .zip .py .js .ts .java .c .cpp .h .json .ipynb`, plus
`.png .jpg .jpeg .webp .gif` through the image button (`IMAGE_EXTENSIONS`; an image whose
name carries no extension — some Android pickers — is accepted by its `Content-Type` when it is
one of `image/png image/jpeg image/webp image/gif`, `isAllowedImage`); **25 MB** cap for both. Refuse with `400 field: "file"`
— "That file type is not allowed" / "File must be under 25 MB". Media (`.mp4`, `.mp3`) is
left out on purpose.

**The Files panel holds at most 30 `PANEL` files per group** (`LIMITS.FILES_PER_GROUP_MAX`,
Run 46). The 31st upload is `409 field: "file"` — "This group's Files panel is full — 30 of
30". `CHAT` attachments do not count. The panel header shows `n / 30` and disables Add at
the cap; the server check is the one that holds.

A file URL that is guessable and unguarded is the single easiest thing for an evaluator to
break.

> **Scope note.** These endpoints also carry chat attachments. Together with the progress bar,
> the preview and the delete button they are the *File upload and management* minor.

---

## 10. Settings modules

### 10.1 Two-factor

| Method | Path | Mock function |
|--------|------|---------------|
| POST | `/api/me/2fa/enable` | `enableTwoFactor()` → `{ secret, otpauthUrl, recoveryCodes[] }` |
| POST | `/api/me/2fa/verify` | `{ code }` — six digits, activates it; `204`. **Mock:** `enableTwoFactor(code)` does both steps and accepts `MOCK_CODE` (`123456`) only; the secret is fixed |
| POST | `/api/me/2fa/disable` | `disableTwoFactor(code)` — TOTP **or** one recovery code; `204`. Ends every session, open sockets included (like a password change) |

Recovery codes: **8 alphanumerics**, CSPRNG, from an alphabet with no look-alikes (no
`O`/`0`, no `I`/`1`), **stored hashed**, single use, burned on use. The TOTP secret is
stored encrypted with AES-GCM under `TOTP_ENC_KEY` (§0.3). A recovery code
bypasses 2FA completely, so it must be the hardest thing to guess in the system.

### 10.2 GDPR

| Method | Path | Mock function |
|--------|------|---------------|
| POST | `/api/me/export` | `exportUserData(challenge)` → JSON; same challenge ladder as deletion (SET-14) |
| POST | `/api/me/deletion-code` | `sendAccountDeletionCode()` → `{ "sentTo": "<email>" }` |
| DELETE | `/api/me` | `deleteAccount(challenge)` |

The export is one JSON object with the keys `user`, `settings`, `connectedAccounts`,
`groups`, `tasks`, `connections`, `connectionRequests`, `messages` (the ones the account
wrote), `files` (metadata of the ones it uploaded, no bytes) and `exportedAt`.

**The challenge — any proof the account has, client's choice:**

1. `{ "password": "…" }` — only for an account that has one (`hasPassword`)
2. `{ "totpCode": "123456" }` — only with 2FA enabled
3. `{ "emailCode": "123456" }` — always; the code comes from `POST /api/me/deletion-code`

The dialog opens on the first rung the account has and offers the others as
"Use … instead"; the server refuses a rung the account does not have
(`400 field: "password"` / `"totpCode"`). Without rung 3 a Google-only account cannot
delete itself at all, which breaks the GDPR minor for exactly those users.

Deletion is a **soft delete**, in one transaction: set `deletedAt`, rename to
`"Deleted account"`, null the avatar, rewrite the email to `deleted+<id>@invalid` (so the
address can register again), keep messages and tasks — then hand over the groups (§5.3):

- sole member → **delete the group**
- was `OWNER` with others left → promote the **earliest-joined `LEADER`**, else the
  **earliest-joined member**, to `OWNER`
- `LEADER` or `MEMBER` → drop the membership

Member counts update. Response:

```json
{ "deletedGroupIds": ["g-7"], "promoted": [{ "groupId": "algo-401", "user": { … Person … } }] }
```

The client uses it for the sign-out message only — the session ends anyway. There is
**no anonymize endpoint**.

### 10.3 Notifications

```json
{
  "id": "n-4",
  "type": "TASK_UPDATED",
  "title": "Sara finished \"Literature review\"",
  "groupId": "capstone-sr",
  "groupName": "Capstone project team",
  "actor": { … Person … },
  "target": { "type": "WORKSPACE", "id": "capstone-sr" },
  "time": "2026-09-14T06:02:00Z",
  "read": false,
  "count": null
}
```

`count` is an integer on `MESSAGES` rows and `null` on every other type.

`target` is what opening the row shows (Run 42, NOT-05): `GROUP` (group page) ·
`WORKSPACE` (the group's workspace: messages, mentions, tasks, files) ·
`REQUESTS` (the group's settings, join requests) · `PROFILE` (`id` is a user id:
connection requests and accepts). The client maps it with `notificationHref`.
Paging and push delivery are backend work with no UI yet; the tab title shows the
unread count client-side.

**Types, and the Settings row that switches each one** (Run 45). Every row has an
`_inApp` and an `_email` switch (§4.3); a type with no row is always delivered.

| `type` | When | Recipient | Settings row |
|--------|------|-----------|--------------|
| `MESSAGES` | a message in a group's chat that does not mention you | every member, chat mode `all` only | Chat messages |
| `MENTION` | `@you`, `@everyone`, or a reply to your message | the mentioned member, modes `all` and `mentions` | Chat messages |
| `TASK_ASSIGNED` | a task created for you or moved onto you; an Everyone task created | the assignee; every other member for an Everyone task | Task assigned to me |
| `TASK_DUE` | 24 h before `dueAt`, once | the assignee (every member for an Everyone task) | Task due soon |
| `TASK_UPDATED` | your task edited or reopened; a task finished | the assignee (every other member for an Everyone task); owner and leaders for "finished" | Task updates |
| `TASK_DELETED` | your task deleted | the assignee (every other member for an Everyone task) | Task updates |
| `MEMBER_JOINED` | someone joined (open join or approved) | every other member | Group activity |
| `MEMBER_LEFT` | someone left on their own | every other member | Group activity |
| `ROLE_CHANGED` | promoted / demoted; ownership transferred | the person changed; **always** when it is you being made owner | Group activity (always-on for the new owner) |
| `GROUP_UPDATED` | name, description, access type or cover changed | every member | Group activity |
| `FILE_ADDED` | a file added to the Files panel | every member but the uploader | Group activity |
| `FILE_REMOVED` | a file removed from the Files panel | every member but the remover | Group activity |
| `MEMBER_REMOVED` | you were removed from a group | the removed person | **always** |
| `GROUP_DELETED` | a group you were in was deleted | every former member | **always** |
| `JOIN_REQUEST` | a request arrived; your request approved / rejected; admitted when a seat opened | owner and leaders; the requester | Join requests |
| `CONNECTION` | a connection request arrived; yours was accepted | the other person | Connections |

There is no `GROUP_INVITE`: invites are not a feature.

**`MESSAGES` is one row per group, not one per message.** It carries `count`, the
title reads `"3 unread messages in Algorithms study group"`, and every new message
bumps the count and moves the row to the top, unread. Serving
`GET /api/groups/{id}/messages` (the member opened the workspace) deletes that
group's row. `MENTION` rows are separate and stay.

| Method | Path | Mock |
|--------|------|------|
| GET | `/api/me/notifications` | `getNotifications()` |
| POST | `/api/me/notifications/read` | `markNotificationsRead(ids)` for `{ ids: [] }`, `markAllNotificationsRead()` for `{ all: true }` |
| DELETE | `/api/me/notifications/{id}` | `deleteNotification(id)` — the × on a bell row |

`GET` is a plain array, newest first, at most 100, of **delivered** rows only: a row held by pause or
quiet hours is not in it until it is released. `POST /read` and `DELETE` answer the list
as it then stands. Unknown ids in `/read` are ignored; `DELETE` of an id that is not
yours is **404** `field: "id"`. `/user/queue/notifications` carries the same object,
pushed when a row is created, when a `MESSAGES` row is bumped, and when a held row is
released.

Emit an event for **every** create, update and delete — the minor requires it. Then
at **delivery** time check, in order: `pauseUntil`, quiet hours, the row's channel
switch, and `messagesMode` for chat. **Pause and quiet hours hold in-app rows and
drop emails**: a held row is delivered when the pause ends or the quiet window
closes (the bell catches up); the email for it is never sent. The always-on types
above ignore the switches but still respect pause and quiet hours (held, not
dropped).

**The client does not filter.** Filtering twice hides notifications the server meant
to deliver.

### 10.4 Support

| Method | Path | Mock |
|--------|------|------|
| POST | `/api/support` | `submitSupportRequest({ category, message, attachmentName })` |

Sign-in required. Persist a row **and** email the team. Return a real ticket id —
`HLQ-` plus 6 uppercase letters or digits, unique — the mock returns a
hardcoded one (`A4F2C`), and an evaluator who files two reports sees the same number
twice. Screenshots are multipart; the mock sends names only.

The request is `multipart/form-data`:

| Part | Rule (`400` with that `field` otherwise) |
|------|------------------------------------------|
| `category` | `Bug`, `Account` or `Something else` |
| `message` | 1–500 characters |
| `attachments` | 0–5 files, PNG, JPG or WebP, 5 MB each |

`201 { "ticketId": "HLQ-7Q2M9K", "category", "message", "attachmentNames": [], "createdAt" }`.
The team email goes to `MAIL_FROM` (there is no separate team address), with Reply-To
set to the reporter and the screenshots attached.

---

## 11. AI tutor — removed in v3.0

Dropped on 25 Nov 2026 (the AI member left the team). No route, table, variable or screen of
the tutor remains. The number stays so §12 and §13 keep theirs.

---

## 12. Integration touch points (frontend)

The v1 table (mock reshaping, Runs 35–37) is done and gone. What remains for the
frontend at integration time, all inside `frontend/`:

| Where | What | Why |
|-------|------|-----|
| `services/api.js` | access token in memory, `Authorization: Bearer`, `POST /api/auth/refresh` on boot and once on a 401, then retry; one refresh at a time across tabs (Web Lock) | §3.1, §3.2 |
| `vite.config.js` | proxy `/api` and `/ws` to `http://localhost:8080` in dev | §0.2 |
| `App.jsx` | new route `/auth/callback` for Google | §3.2 |
| `EditProfileView`, `ProfileView` | nested `academic` and `links { github, linkedin, portfolio }` ↔ flat fields and `links[{ label, url }]`; the avatar as an upload; no banner editor and no location field | §4.1, §4.2 |
| `SettingsView` | 2FA in two calls (`enable`, then `verify`) with the server's secret; `timeZone` sent when it differs | §10.1, §4.3 |
| `CreateGroupModal`, `GroupSettingsView` | stock covers only, no cover upload | §5.2 |
| `App.jsx` | `isAuthenticated` from the refresh result, not `sessionStorage.halaqa_auth`; `getMyGroups()` / `getExploreGroups()` / `getGroupById()` are sync reads of the seed — replaced by one async group store (`data/groups.js` with `get` / `subscribe`) that App and every list read | SH-05 |
| `GroupDetailView`, `LeaveGroupDialog`, `DashboardView` / `ExploreView` (`hasPendingRequest`), workspace re-reads (`getTasksForGroup`, `getMessagesForGroup`, `listFiles`) | sync seed reads → the async call, or the payload field (`group.pendingRequest`, roster from `GET /members`) | X-02 |
| `ConnectionsView` | search by name only | §7 |
| `NotificationMenu` | `getNotifications()` sync → `GET /api/me/notifications` + `/user/queue/notifications`; `group` → `groupName` | §10.3 |
| chat and Files panel | a file `url` dies after 15 minutes: refetch the list and use the fresh one | §9 |
| `services/socket.js` (new) | STOMP over WebSocket at `/ws`, JWT on connect, subscriptions of §8.3, reconnect with backoff | §8.3 |
| `data/*.js`, `services/*Mock.js` | each function body → one `api.*` call; seeds and `DEMO_EMPTY` deleted; `MockupToggle` deleted | §1.0 |

---

## 13. Changing this document

A shape here is load-bearing for several people working in separate folders. To change one:
say so in the group chat, Fawaz changes this file on `main`, then each side changes its folder
on its branch. A change made in code first and written down later is how the halves drift, and
the drift is only discovered in the last week. Nobody but Fawaz commits to this file.
