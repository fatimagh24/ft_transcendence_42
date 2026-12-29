# Halaqa backend

## Run locally

Install Java 21 and start Docker. From the repository root, run the following in a POSIX shell. Copy the two examples once, then fill the blank values using the table below: Docker Compose reads the root `.env`, the API on your computer reads `backend/.env`. Use the same database username and password in both.

```sh
cp -n .env.example .env
cp -n backend/.env.example backend/.env
```

Start PostgreSQL and the development mailbox (`docker-compose.dev.yml` opens their ports on this computer only), then the API.

```sh
docker compose -f docker-compose.yml -f docker-compose.dev.yml up -d db mailpit
cd backend/halaqa-backend
sh mvnw spring-boot:run
```

Without Java, run the API in Docker as well: add `backend` at the end of the compose command and skip the last two lines. Check the API at `http://localhost:8080/actuator/health`. Open `http://localhost:8025` to read development verification emails. Flyway runs on startup. To seed an empty database, set the profile to `dev` or `demo` and supply `SEED_PASSWORD` before starting. Sign in as `alex@halaqa.edu` or `sara@halaqa.edu` with that password.

## Configuration

| Variable | Value or purpose |
|---|---|
| DATABASE_URL | PostgreSQL JDBC URL. In a container use the database service hostname. |
| POSTGRES_USER, POSTGRES_PASSWORD | Credentials for the application database. |
| JWT_SECRET | Signing secret of at least 32 bytes. Generate with `openssl rand -hex 48`. |
| JWT_ACCESS_TTL_SECONDS | Access-token lifetime, default 3600 seconds. |
| TOTP_ENC_KEY | Base64 encoding of exactly 32 random bytes, generated with `openssl rand -base64 32`. Keep this key across restarts. |
| FRONTEND_URL | Browser origin for CORS and redirects, usually `http://localhost:5173` in development. |
| GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET | Web OAuth client credentials. Register `http://localhost:5173/api/auth/oauth/google/callback` and `https://localhost:8443/api/auth/oauth/google/callback` for the project entry points. |
| SMTP_HOST, SMTP_PORT | Mailpit uses localhost and 1025 when running Spring on the host. |
| SMTP_USER, SMTP_PASSWORD | Optional SMTP authentication. Leave blank for local Mailpit. |
| SMTP_AUTH | Set `true` for STARTTLS authentication (e.g. Gmail); `false` for local Mailpit. |
| MAIL_FROM | Sender address and support ticket destination. |
| FILE_STORAGE_DIR | Writable directory for uploaded bytes. Use a persistent volume mounted at `/data/files` in Docker. |
| SPRING_PROFILES_ACTIVE, SEED_PASSWORD | Enable demo data as described above. Leave the seed password empty for normal operation. |

## Verify and build

From `backend/halaqa-backend`, run `sh mvnw -B verify` (or `mvnw.cmd -B verify` on Windows). Integration tests start their own PostgreSQL 16 container and need a reachable Docker daemon. From the repository root, build the service with `docker build -t halaqa-backend ./backend`. The runtime listens on port 8080.

[Database schema](docs/schema.md) · [API contract](../docs/HALAQA-API-CONTRACT.md)
