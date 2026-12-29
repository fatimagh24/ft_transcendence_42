# Frontend

## Frontend stack

| Part | What | Why |
|---|---|---|
| React 18 | The framework: the screens are components, the state lives in hooks | One component is written once and used everywhere (a group card, a dialog, a button). The subject counts React as a frontend framework. |
| Vite 6 | Development server and build | Starts in a second and reloads only the changed file. In development it passes `/api` and `/ws` to the backend, so the browser sees one address, like in production. |
| Tailwind CSS 3 | Styling with small classes | The look stays the same everywhere: every colour is a token, never a hard-coded value. |
| lucide-react | Icons | One clean icon set, only the icons we use go into the build. |
| @stomp/stompjs | The live connection | Chat, tasks, presence and notifications arrive at once, without a refresh. |
| qrcode | The 2FA QR code | Drawn in the browser from the server's `otpauth` address. |

There is no state library: the app-wide preferences (theme, time format, pinned groups, the focus timer) are small modules with `get`, `set` and `subscribe`.

## Features I built

- **Sign up, sign in, sign out**, email code, forgotten password, Google sign-in (needs the Google keys in `.env`), two-step verification with recovery codes.
- **Home**: focus timer (25 / 15 / 5 minutes or custom, keeps running on other pages), pinned groups, my tasks with a calendar.
- **Groups and Explore**: my groups and every group, search, filters, sort, list or grid, pages.
- **Group page**: join, ask to join, members, owner and leaders.
- **Workspace**: group chat (mentions, replies, pictures and files), tasks, files panel (at most 30 files), members, a side panel that can be dragged wider.
- **Group settings**: name, cover, description, tags, who may join, members and roles, join requests, transfer of ownership, delete.
- **Connections**: requests, accept, decline, cancel, remove, search by name.
- **Profile**: avatar with cropping, tagline, bio, university, skills, interests, goals, links.
- **Settings**: theme, time format, notifications (in the app and by email, pause, quiet hours), presence, privacy, password, 2FA, Google link, email change, export of my data, delete my account, report a problem.
- **Notifications**: the bell, one row per event, each row opens the right page.
- **Privacy Policy and Terms of Service** pages.
- **Errors**: every list has a loading state, an empty state and an error with Retry; a double click sends once; the server's text shows under the field it names.

## Modules I worked on

Open the app at `https://localhost:8443`. Demo people: `alex@halaqa.edu`, `sara@halaqa.edu` and `omar@halaqa.edu`, password `SEED_PASSWORD` from `.env`. Two windows: one normal, one private. Emails (sign-up codes, reset codes) arrive in the Mailpit mailbox at `https://localhost:8445`.

| Module | How it is made | How to see it in one minute |
|---|---|---|
| Framework, frontend | React components and hooks, built by Vite | Every page; `frontend/src/components/` |
| Design system | Colours as CSS variables in `src/tokens.css` (light and dark), mapped to Tailwind names; fonts: the system font for text and headings, JetBrains Mono for numbers; lucide icons; reusable parts in `components/common/` (Modal, ConfirmDialog, Toast, Select, SearchInput, SortControl, Pagination, Avatar, PresenceDot, Skeleton, EmptyState, ErrorState, SaveBar, PasswordField…) and `components/groups/` (GroupCard, MemberRow, Mentions…) | Settings → theme Dark; open Explore, a dialog and a form: same parts everywhere |
| User interaction | Chat in the workspace, public profiles, connections | Alex writes in a group, Sara sees it; open Sara's profile, press Connect |
| Standard user management | Sign-up with email code, profile edit, avatar, presence dot | Sign up (the code is in Mailpit), edit the profile, change the avatar, set "Do not disturb" |
| Organization system | Groups with one owner, leaders and members; open groups and groups on request | Create a group, make Sara leader, approve a join request |
| Advanced search | Explore: search box, category / type / access filters, sort with direction, pages | Explore → type a word, pick two filters, change the sort |
| File upload and management | Files panel and chat attachments: allowed types, 25 MB, at most 30 files per group (counter `n / 30`), real progress, cancel, delete | Workspace → Files → Add three files |
| Real-time (WebSockets) | One STOMP connection (`services/socket.js`), heart-beats, reconnects by itself | Two windows in one group: a message appears at once; stop the backend: "Reconnecting…" |
| Real-time collaborative features | The task board, the roster and presence update live for everyone | Sara finishes a task, Alex's board changes |
| Notification system | The bell, one row per event, settings per type | Sara joins Alex's group: Alex's bell shows it |
| OAuth 2.0 | "Continue with Google" → `/auth/callback` reads the answer (`GoogleCallbackView`), clear texts for every error. Needs `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` in `.env` | Sign in with Google; press Cancel on Google's page |
| 2FA | Settings → Security: QR code, 6-digit code, 10 recovery codes; sign-in asks for the code | Turn 2FA on, sign out, sign in again |
| GDPR | Export of my data, account deletion with a proof, true privacy page, no third-party requests (even the fonts are ours) | Settings → Account → Export my data |

## My contribution

- My part of the team: the frontend and connecting it to the backend, the API contract (`docs/HALAQA-API-CONTRACT.md`) and the team plans.
- The screens were first built on fake data, so the frontend did not wait for the backend. Then each screen was connected to the real server, one step at a time, so the app worked after every step. The fake data was removed at the end.
- **Problem:** the refresh cookie can be used only once, so two tabs refreshing together ended the session. **Fix:** one refresh at a time, also across tabs (a Web Lock).
- **Problem:** Chrome slows the timers of a hidden tab, so the heart-beats came late and people looked offline. **Fix:** the heart-beats are sent from a worker.
- **Problem:** pressing F5 quickly signed you out, because the page reloaded before the new cookie arrived. **Fix:** a 30-second grace on the server for the same sign-in.
- **Testing:** every step was tested by hand in Chrome and on a phone, and browser tests check every page in light and dark, desktop and phone, with a clean console.

## How AI was used

Claude Code (Anthropic) was used for writing and reviewing code, the team plans and the automated browser tests. Every change was tested by hand before it was committed.
