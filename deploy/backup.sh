#!/bin/sh
# One backup: the database and the uploaded files, in a folder named with the date.
set -eu

KEEP=${BACKUP_KEEP:-7}
NAME=$(date +%Y%m%d-%H%M%S)
TMP=/backups/.making-$NAME

mkdir -p "$TMP"
trap 'rm -rf "$TMP"' EXIT

pg_dump --format=custom --file="$TMP/db.dump" halaqa
tar -czf "$TMP/files.tar.gz" -C /data/files .

mv "$TMP" "/backups/$NAME"
echo "backup ok: $NAME"

# Keep only the newest ones
ls -1 /backups | grep '^[0-9]' | sort -r | tail -n +$((KEEP + 1)) | while read -r OLD; do
  rm -rf "/backups/$OLD"
  echo "old backup removed: $OLD"
done
