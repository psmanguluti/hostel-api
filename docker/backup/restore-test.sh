#!/usr/bin/env bash
# Proves the newest backup can really be restored: restores it into a throw-away database and counts collections.
set -euo pipefail

BACKUP_DIR="${BACKUP_DIR:-/backups}"
MONGODB_URI="${MONGODB_URI:?MONGODB_URI is required}"
DB_NAME="${DB_NAME:-hostel}"
RESTORE_BIN="${RESTORE_BIN:-mongorestore}"

latest="$(ls -1t "$BACKUP_DIR"/daily/hostel-*.archive.gz* 2>/dev/null | head -n 1 || true)"
[ -n "$latest" ] || { echo "no backup found in $BACKUP_DIR/daily"; exit 1; }
echo "restoring $(basename "$latest") into restore_test"

archive="$latest"
if [[ "$latest" == *.enc ]]; then
  : "${BACKUP_PASSPHRASE:?BACKUP_PASSPHRASE is needed to decrypt}"
  archive="$(mktemp)"; trap 'rm -f "$archive"' EXIT
  openssl enc -d -aes-256-cbc -pbkdf2 -iter 200000 -pass env:BACKUP_PASSPHRASE -in "$latest" -out "$archive"
fi

"$RESTORE_BIN" --uri="$MONGODB_URI" --archive="$archive" --gzip --drop \
  --nsFrom="${DB_NAME}.*" --nsTo="restore_test.*" >/dev/null
echo "restore OK. Collections restored:"
mongosh "${MONGODB_URI%/*}/restore_test?${MONGODB_URI#*\?}" --quiet --eval 'db.getCollectionNames().length + " collections, users: " + db.users.countDocuments()' 2>/dev/null || true
mongosh "${MONGODB_URI%/*}/restore_test?${MONGODB_URI#*\?}" --quiet --eval 'db.dropDatabase().ok' >/dev/null 2>&1 || true
