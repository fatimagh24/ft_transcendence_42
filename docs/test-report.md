# Test report

The list tracks end-to-end verification of the frontend and system checks (`FT-01` to `FT-44`). On 18 Dec 2026 an automated Chromium Playwright QA suite (38 live checks across desktop `1440px`, tablet `768px`, and mobile `390px` in light and dark mode with browser console/network assertions), live Docker backup/restore verification, and the full backend Testcontainers suite ran against the production Docker stack at `https://localhost:8443` (`https://localhost:8444` Gatus, `https://localhost:8445` Mailpit). `"ok"` means the checked item passed completely; `"partly"` means automated/stubbed checks passed with the remaining manual scope stated in the notes.

| Test | Date | Who | Result | Notes |
|------|------|-----|--------|-------|
| FT-01 Start | 18 Dec | Fawaz | ok | `docker compose up --build -d` brought up all 7 containers healthy (`:8443` app, `:8444` Gatus 4/4 UP, `:8445` Mailpit); live `backup.sh` -> `docker compose down -v` -> `restore.sh` DR drill recovered created group + file |
| FT-02 Legal pages | 18 Dec | browser test | ok | Terms of Service and Privacy Policy links from Sign-in, cross-navigation between pages, and Return to Login verified on `:8443` |
| FT-03 Sign up | 18 Dec | browser test | ok | Validation refusal, Mailpit 6-digit OTP verification, wrong code rejection, and initial login verified on `:8443` |
| FT-04 Sign in | 18 Dec | browser test | ok | Wrong password error, valid sign-in, F5 reload preserves session, sign out + browser Back guard verified on `:8443` |
| FT-05 Reset password | 18 Dec | browser test | ok | Reset code from Mailpit, wrong code refused, new password sign-in works, old password rejected on `:8443` |
| FT-06 Two people | 18 Dec | browser test | ok | Two isolated browser contexts signed into two accounts simultaneously inside one group workspace on `:8443` |
| FT-07 Two tabs | 18 Dec | browser test | ok | Two open tabs reloaded simultaneously 3 times without losing the session on `:8443` |
| FT-08 Console | 18 Dec | browser test | ok | All 38 live Chromium checks across 1440/768/390 px in light and dark: 0 app console errors, 0 console warnings, 0 page errors; only Chrome's 15 expected network/WS status lines during intentional negative tests (`400`/`401`/`404`/`409` and `502` while backend stopped) |
| FT-09 Profile | 18 Dec | browser test | ok | Tagline/bio edit + F5 persistence, Share profile link, visible email without academic info, avatar crop upload + removal (`Photo removed`) verified on `:8443` |
| FT-10 Friends and online status | 18 Dec | browser test | ok | Connection request, incoming accept, live presence dot (`Do not disturb` in `FT-31`), and connection removal verified on `:8443` |
| FT-11 Public profile | 18 Dec | browser test | ok | Opened by Share URL showing email privacy rule, Connect/Pending transitions, and direct A->B profile navigation |
| FT-12 Google | 18 Dec | browser + backend | partly | `/api/auth/oauth/google/authorize?intent=login` redirects to `accounts.google.com` with `:8443` callback, `/auth/callback?error=CANCELLED` recovers cleanly, and stubbed OAuth tests (`GoogleOAuthIntegrationTest`) pass; live Google login requires manual browser sign-in |
| FT-13 Link and unlink Google | 18 Dec | browser + backend | partly | Settings -> Account "Link Google account" UI and stubbed link/unlink integration tests (`GoogleOAuthIntegrationTest`) pass; live Google account link/unlink requires manual browser sign-in |
| FT-14 2FA | 18 Dec | browser test | ok | Enabled 2FA with TOTP secret, captured 10 recovery codes, signed in via `/login/2fa` using recovery code, disabled 2FA with second recovery code |
| FT-15 Export | 18 Dec | browser test | ok | GDPR JSON archive downloaded (`user.email` verified) with password proof, plus notification email in Mailpit (`:8445`) |
| FT-16 Delete account | 18 Dec | browser test | ok | Deleted both QA accounts with password proof on `:8443` (verified 0 leftover QA rows in Postgres); 2FA-proof delete covered on 12 Dec dev run and backend tests |
| FT-17 Email change | 18 Dec | browser test | ok | Requested email change in Account settings, confirmed link from Mailpit (`:8445`), verified updated address after F5 reload |
| FT-18 Report a problem | 18 Dec | browser test | ok | Created `HLQ-XXXXXX` support ticket with PNG screenshot and verified delivery to `no-reply@halaqa.local` in Mailpit (`:8445`) |
| FT-19 Create a group | 18 Dec | browser test | ok | Created group found in Explore and joined live by second account on `:8443` |
| FT-20 Edit a group | 18 Dec | browser test | ok | Owner updated description (`Group settings updated successfully.`); non-leader member redirected cleanly away from settings |
| FT-21 Add people | 18 Dec | browser test | ok | Request to Join (`Request Pending Leader Approval`) approved by owner cleanly |
| FT-22 Remove people | 18 Dec | browser test | ok | Owner kicked member (`Removed ... from the group`) cleanly |
| FT-23 Roles | 18 Dec | browser test | ok | Promote to Leader, Demote to Member, and non-leader settings redirect verified |
| FT-24 Full group | 18 Dec | browser test | ok | Group at `2 / 2 spots` refused additional join request (`This group is full`) |
| FT-25 Delete a group | 18 Dec | browser test | ok | Owner deleted group cleanly (`Deleted "..."`) |
| FT-26 Search | 18 Dec | browser test | ok | Search (including page-2 reset fix), category filter, sort by Name, and per-page selector (`5` of `10`) verified on Explore |
| FT-27 Chat | 18 Dec | browser test | ok | Live chat between two browsers plus `@Ali` and `@Ali Hassan` longest-first mention chips rendered accurately |
| FT-28 Chat files | 18 Dec | browser test | ok | Chat image attachment with caption uploaded and received live by second browser |
| FT-29 Load earlier | 18 Dec | browser test | ok | Posted 55+ messages, reloaded page, clicked `Load earlier`, and confirmed `msg-1` restored |
| FT-30 Connection lost | 18 Dec | browser test | ok | Stopped `backend` container -> ErrorState `Retry` rendered; started `backend` -> `Retry` recovered cleanly |
| FT-31 Presence | 18 Dec | browser test | ok | Changed status to `Do not disturb` in Privacy settings; updated live in second browser's Members panel |
| FT-32 Live board | 18 Dec | browser test | ok | Task create, finish (`Done (1)`), edit, and delete updated live across both browser windows without refresh |
| FT-33 Tasks | 18 Dec | browser test | ok | Task created with deadline and assignee, finished by assignee, edited by leader, and deleted cleanly |
| FT-34 Files panel | 18 Dec | browser test | ok | Files panel counter `0 / 30` -> `1 / 30`, live file sync to second browser, removal back to `0 / 30` |
| FT-35 File access | 18 Dec | browser test | ok | Signed `/api/files/...` URL downloaded (`200`), tampered signature rejected (`403`) |
| FT-36 Notifications | 18 Dec | browser test | ok | Notification bell received live mentions/updates and `Mark all read` worked; single-item delete covered in 12 Dec dev run and backend tests |
| FT-37 Notification settings | 18 Dec | browser test | ok | Toggled notification switch in Settings -> Notifications, saved, and verified persistence across F5 |
| FT-38 Light, dark, phone | 18 Dec | browser test | ok | Checked `1440x900`, `768x1024`, and `390x844` in light across 11 routes, plus `1440x900` and `390x844` in dark across 5 routes (`scrollWidth <= innerWidth`, 0 horizontal overflow) |
| FT-39 Keyboard | 18 Dec | browser + 12 Dec | partly | `18 Dec`: `Enter` submits chat/forms, `Escape` closes notification bell and modal dialogs; `12 Dec` dev run also checked `Enter` opening cards/rows |
| FT-40 Break it | 18 Dec | browser test | ok | `<script>alert(1)</script>` escaped as plain text (`0` dialogs), unknown `/groups/...` and `/user/...` IDs render clean empty states with `0` JS errors |
| FT-41 Race | 18 Dec | Fawaz | ok | `mvnw.cmd -B verify` ran 62 test classes / 454 tests (`Tests run: 454, Failures: 0, Errors: 0, Skipped: 0`, including PostgreSQL Testcontainers race tests in `JoinRequestIntegrationTest`, `FileIntegrationTest`, `ConnectionIntegrationTest`, and `AuthServiceTest`) |
| FT-42 No tutor | 18 Dec | Fawaz | ok | `git grep -n -i tutor -- frontend backend/halaqa-backend/src/main/java` returned no matches |
| FT-43 README | 18 Dec | Fawaz | partly | Single-command `docker compose up --build -d` and `backup.sh`/`restore.sh` DR drill verified locally; clean-clone walkthrough on evaluation/42 machine still to run |
| FT-44 Git | 18 Dec | Fawaz | ok | `git shortlog -sn HEAD` confirmed commits from all four team members |
