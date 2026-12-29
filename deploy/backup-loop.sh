#!/bin/sh
# Makes a backup, waits, makes the next one, forever.
chown 10001:10001 /data/files   # the backend writes its files as user 10001

while true; do
  sh /deploy/backup.sh || echo "backup FAILED"
  sleep "${BACKUP_EVERY_SECONDS:-86400}"
done
