#!/usr/bin/env bash
# Runs the backup every day at BACKUP_HOUR_UTC (default 01:00 UTC = 03:00 in Malawi).
# Once a month (day 15) it also restore-tests the newest backup when RESTORE_TEST=true.
set -uo pipefail
if [ -z "${BACKUP_PASSPHRASE:-}" ] && [ "${ALLOW_UNENCRYPTED_BACKUPS:-false}" != "true" ]; then
  echo "ERROR: BACKUP_PASSPHRASE is not set. Add it to .env (long random text) and run: docker compose --profile backup up -d" >&2
  exit 1
fi
HOUR="${BACKUP_HOUR_UTC:-1}"
echo "backup service started: daily at ${HOUR}:00 UTC"
while true; do
  now=$(date -u +%s)
  next=$(date -u -d "today ${HOUR}:00" +%s)
  [ "$next" -le "$now" ] && next=$(date -u -d "tomorrow ${HOUR}:00" +%s)
  sleep $((next - now))
  /usr/local/bin/backup.sh || echo "backup run failed"
  if [ "${RESTORE_TEST:-true}" = "true" ] && [ "$(date -u +%d)" = "15" ]; then
    /usr/local/bin/restore-test.sh || echo "restore test FAILED"
  fi
done
