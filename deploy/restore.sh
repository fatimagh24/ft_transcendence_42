#!/bin/sh
# Puts a backup back. Without a name it takes the newest one.
set -eu

NAME=${1:-$(ls -1 /backups | grep '^[0-9]' | sort -r | head -n 1)}
DIR=/backups/$NAME

if [ ! -f "$DIR/db.dump" ]; then
  echo "There is no backup called: $NAME"
  exit 1
fi

echo "restoring $NAME"
dropdb --if-exists --force halaqa
createdb halaqa
pg_restore --no-owner --exit-on-error --dbname=halaqa "$DIR/db.dump"

find /data/files -mindepth 1 -delete
tar -xzf "$DIR/files.tar.gz" -C /data/files
chown -R 10001:10001 /data/files

echo "restore ok: $NAME"
