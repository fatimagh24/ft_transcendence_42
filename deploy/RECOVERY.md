# Halaqa: how to recover

Backups are made automatically by the `backup` container: once at start, then every
`BACKUP_EVERY_SECONDS`. Each one is a folder in `backups/` with `db.dump` (the database) and
`files.tar.gz` (the uploaded files). The newest `BACKUP_KEEP` are kept.

## Make a backup now

    docker compose exec backup sh /deploy/backup.sh

## Something was deleted by mistake

    docker compose stop backend
    docker compose run --rm --no-deps backup sh /deploy/restore.sh
    docker compose start backend

Add the name of a backup at the end of the second line to choose an older one.

## Everything is lost (the volumes are gone)

    docker compose up -d --wait db
    docker compose run --rm --no-deps backup sh /deploy/restore.sh
    docker compose up -d

## Check

Open https://localhost:8444 (all green) and sign in on https://localhost:8443.
