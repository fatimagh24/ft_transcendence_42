# Halaqa: DevOps (Docker, HTTPS, status page, backups)

This part explains how to run the whole project with **one command**, what each container does,
and how the DevOps module (health check, status page, backups, recovery) works.

## How to run Halaqa

### What you need

- Docker and Docker Compose **version 2 or newer** (check with `docker compose version`)
- Google Chrome
- About **6 GB** of free disk space (the first build downloads and compiles everything)
- On Windows: WSL 2, with Docker Desktop running and its WSL integration turned on for your distro

### Steps

1. Get the project:

```bash
git clone git@github.com:man-Yocto/spaceSync.git
cd spaceSync
```

2. Make your own `.env` file. It holds the passwords and is **never committed to Git**:

```bash
cp .env.example .env
```

3. Make three secrets and paste each result into `.env`, after its `=`:

```bash
openssl rand -hex 16       # POSTGRES_PASSWORD
openssl rand -hex 32       # JWT_SECRET
openssl rand -base64 32    # TOTP_ENC_KEY (must be exactly 32 bytes)
```

4. Write any password after `SEED_PASSWORD=` in `.env`. All the demo people sign in with it.

5. Fill the two Google lines, `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET`. They are needed for
   **Continue with Google** (see [Google sign-in](#google-sign-in)). The values come from the team
   (Fawaz). They are secrets, so they are never in Git: ask for them in a private message.
   Without them the rest of the app works, and the Google button shows a clear message.

6. Start everything. This is the one command of the project:

```bash
docker compose up --build -d
```

   The first start takes 5 to 10 minutes.

7. Check that the containers are healthy:

```bash
docker compose ps
```

   `db`, `backend`, `frontend` and `caddy` must say **healthy**. `mailpit`, `status` and `backup`
   must say **Up**.

8. Open `https://localhost:8443` in Chrome. Chrome shows a certificate warning (see
   [The addresses](#the-addresses)). Click **Advanced**, then **Proceed to localhost**.

9. Sign in with one of the demo people (see [Demo accounts](#demo-accounts)) and the
   `SEED_PASSWORD` from your `.env`.

### Demo accounts

On the first start, with `SPRING_PROFILES_ACTIVE=demo`, the backend fills the empty database with demo
people and groups. They all use the password you wrote in `SEED_PASSWORD`.

| Email | Use |
| --- | --- |
| `alex@halaqa.edu` | The main demo person |
| `sara@halaqa.edu` | The second person: open her in a private window to test two people at once |
| `omar@halaqa.edu` | A third person |
| `maya@halaqa.edu` | A fourth person |

The demo data is made only when the database is empty. After `docker compose down -v` the
database is new and the demo people are made again.

### Google sign-in

The **Continue with Google** button needs a Google project made for Halaqa.
It gives two values, the client ID and the client secret, which go in `.env` as `GOOGLE_CLIENT_ID` and
`GOOGLE_CLIENT_SECRET`. The project accepts only these two redirect addresses, so the app must be
opened on one of them:

- `https://localhost:8443` (the Docker version, this is the one to use)
- `http://localhost:5173` (the development server)

If you open the app on another address or port, Google refuses the sign-in.

### Stop and start again

| Command | What it does |
| --- | --- |
| `docker compose stop` | Stops everything. The data stays. |
| `docker compose up -d` | Starts it again without building. |
| `docker compose down` | Deletes the containers. The data (volumes) stays. |
| `docker compose down -v` | **Deletes the data too.** Use it only to start from zero. |

## The variables

All variables are listed in `.env.example`. The real values go in `.env`.

| Variable | Used by | What it is |
| --- | --- | --- |
| `POSTGRES_USER` | db, backend, backup | Database user name (`halaqa`) |
| `POSTGRES_PASSWORD` | db, backend, backup | Database password. Make it with `openssl rand -hex 16` |
| `JWT_SECRET` | backend | Secret that signs the sign-in tokens. Make it with `openssl rand -hex 32` |
| `JWT_ACCESS_TTL_SECONDS` | backend | How long a sign-in token lives, in seconds (`3600`) |
| `TOTP_ENC_KEY` | backend | Key that encrypts the two-factor secrets. Exactly 32 bytes: `openssl rand -base64 32` |
| `FRONTEND_URL` | backend, caddy | The address people open in the browser: `https://localhost:8443`. No slash at the end |
| `GOOGLE_CLIENT_ID` | backend | Google sign-in. Needed for the Google button. Value comes from the team (Fawaz) |
| `GOOGLE_CLIENT_SECRET` | backend | Google sign-in. Needed for the Google button. Value comes from the team (Fawaz). A secret: never commit it |
| `SMTP_HOST` | backend | Mail server. `mailpit` is the fake mailbox inside Docker |
| `SMTP_PORT` | backend | Mail port (`1025`) |
| `SMTP_USER` | backend | Mail user. Empty, because Mailpit needs none |
| `SMTP_PASSWORD` | backend | Mail password. Empty, because Mailpit needs none |
| `SMTP_AUTH` | backend | `true` to sign in over STARTTLS (a real server such as Gmail), `false` for Mailpit |
| `MAIL_FROM` | backend | The sender address of the emails (`no-reply@halaqa.local`) |
| `SPRING_PROFILES_ACTIVE` | backend | `demo` fills an empty database with demo people and groups |
| `SEED_PASSWORD` | backend | The password of all demo people |
| `BACKUP_EVERY_SECONDS` | backup | Time between two backups (`86400` is one day) |
| `BACKUP_KEEP` | backup | How many backups are kept (`7`) |

## The addresses

| Address | What it is |
| --- | --- |
| `https://localhost:8443` | The Halaqa app. Paths that start with `/api` and `/ws` go to the backend, the rest goes to the website |
| `https://localhost:8444` | The status page |
| `https://localhost:8445` | The mailbox (Mailpit). The emails with the codes arrive here. No real email leaves the computer |

**The certificate warning.** Caddy makes the HTTPS certificate by itself (`tls internal`), and no
trusted company signed it. So Chrome says "Your connection is not private". The connection is still
encrypted. Click **Advanced**, then **Proceed to localhost**, once for each of the three addresses.

We use ports 8443 to 8445 and not 443, because on a school machine we are not admin and cannot open
port 443. Plain `http://localhost:8443` does not show the website: only HTTPS works.

## The services

Only **caddy** has open ports. The other containers talk to each other on a private Docker network,
so nobody outside can reach the database or the backend directly.

| Container | What it does | Why we chose it |
| --- | --- | --- |
| `caddy` | The only door. HTTPS, and sends each request to the right container | It makes the certificate by itself, and its config file is short |
| `frontend` | Serves the website files with nginx. The image is built in two parts: Node builds the site, nginx only keeps the result | The final image is small. `try_files` makes refreshing a page like `/groups/5` work |
| `backend` | The Java (Spring Boot) program | Written by the backend team, built from their Dockerfile |
| `db` | PostgreSQL 16. The data is on the `db_data` volume | The database the backend needs. A volume keeps the data when the container is deleted |
| `mailpit` | A fake mailbox. It catches the emails with codes and shows them on a web page | No real email is sent, and no mail account is needed |
| `status` | Gatus. Checks every part every 30 seconds and shows the answers on a page | Small, and configured with one file (`deploy/status.yaml`) |
| `backup` | Saves the database and the uploaded files, then waits and does it again | Reuses the `postgres:16-alpine` image, which already has `pg_dump` and `pg_restore` |

Volumes: `db_data` (the database), `files` (the uploaded files), `caddy_data` and `caddy_config`
(the certificate and Caddy settings).

`depends_on` with `service_healthy` makes a container wait until the one it needs is really ready
(for example, the backend waits for the database, and caddy waits for the backend and the website).

## Module: health check, status page, backups, recovery

### Health check and status page

Gatus reads `deploy/status.yaml` and asks four things every 30 seconds:

- **Website**: does `http://frontend:80/` answer 200?
- **Backend**: does `/actuator/health` answer 200 and say `UP`?
- **Database**: is the port `db:5432` open?
- **Mailbox**: is the port `mailpit:1025` open?

The results are on `https://localhost:8444`. A line is green when the answer matches, red when not.

### Automatic backups

The `backup` container runs `deploy/backup-loop.sh`. It makes a backup when it starts, then every
`BACKUP_EVERY_SECONDS`. One backup is a folder in `backups/` with:

- `db.dump`: the whole database (made with `pg_dump`)
- `files.tar.gz`: the uploaded files

The folder gets its real name (the date and time) only when it is complete, so a broken backup is
never used. Only the newest `BACKUP_KEEP` backups are kept. The `backups/` folder is a normal folder
on the computer (not a volume), so it survives `docker compose down -v`. It is in `.gitignore`.

### Recovery

`deploy/restore.sh` puts a backup back: it deletes the broken database, makes a new one, fills it
from `db.dump`, and unpacks the files. The full instructions are in `deploy/RECOVERY.md`.

### See it in one minute

1. Open `https://localhost:8444`: four green lines.
2. Run `docker compose stop mailpit`, wait one minute, refresh: **Mailbox** is red. Run
   `docker compose start mailpit`: it becomes green again.
3. Make a backup: `docker compose exec backup sh /deploy/backup.sh`, then `ls backups`.
4. Lose everything: `docker compose down -v`.
5. Bring it back:

```bash
docker compose up -d --wait db
docker compose run --rm --no-deps backup sh /deploy/restore.sh
docker compose up -d
```

6. Sign in again: the data is back.

## My contribution

I did the Docker part of the project:

- The `docker-compose.yml` that starts all seven containers with one command
- `docker-compose.dev.yml`, which opens ports only for developers
- The website image (`frontend/Dockerfile`, `frontend/nginx.conf`, `frontend/.dockerignore`)
- HTTPS with Caddy (`deploy/Caddyfile`)
- The status page (`deploy/status.yaml`)
- The backup and recovery scripts (`deploy/backup.sh`, `backup-loop.sh`, `restore.sh`, `RECOVERY.md`)
- `.env.example`, `.gitattributes` and `.gitignore`

I worked through the Docker configuration step by step, used Docker Compose health checks and service dependencies to control startup order, configured Caddy as the reverse proxy, and tested the backup and recovery process to verify that the database and uploaded files could be restored.

**What was hard:** The `backend` container was not healthy when I first started the project.
This blocked other containers: `caddy` and `backup` wait for the backend to be healthy
(`depends_on` with `service_healthy`), so they could not start either, and the website could not
be opened.

**How I solved it:**

1. I ran `docker compose ps` to see which containers were the problem. The database was healthy,
   so only the backend was wrong.
2. I read the backend log with `docker compose logs backend` and looked for the **first** line with
   `Caused by`. The first error is the real cause, and the lines after it are only the result.
3. The cause was in my `.env` file: `TOTP_ENC_KEY` was wrong. The backend needs a key of exactly
   32 bytes, and mine was made with the wrong command. I made a new one with
   `openssl rand -base64 32` and pasted it into `.env`.
4. I restarted only the backend with `docker compose up -d backend` and waited up to two minutes,
   because the backend needs time to start before Docker marks it healthy.
5. I checked the result. `docker compose ps` showed `backend` as healthy, and
   `docker compose logs backend` showed the line `Seeded 10 people and 10 groups`. Then `caddy`
   and `backup` started by themselves, because the container they were waiting for was ready.

What I learned: when a container is not healthy, do not guess. Read its log, find the first error,
fix that one thing, and check again. A `${VARIABLE:?...}` line in the compose file also helps: if a
value in `.env` is empty, Docker stops with a clear message that names the variable.

## How AI was used

I used Claude as an AI-assisted development and learning tool throughout the DevOps implementation.

AI assistance included:

- Understanding the project requirements and breaking down the DevOps tasks into manageable steps.
- Getting initial guidance and examples for Docker Compose, Dockerfiles, Caddy configuration, and Gatus monitoring.
- Getting help with the structure and logic of the automated backup and recovery scripts.
- Understanding Docker networking, container dependencies, health checks, HTTPS, and environment variables.
- Reviewing configurations, identifying potential issues, and suggesting improvements.

I reviewed and adapted the suggested configurations to fit our project requirements. I also ran commands, tested the setup, investigated issues, and verified the implementation on my own machine.

AI was used as a supporting tool for learning, development, and troubleshooting, while I remained responsible for understanding and validating the final implementation.
