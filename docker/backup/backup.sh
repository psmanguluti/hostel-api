#!/usr/bin/env bash
# Nightly MongoDB backup: dump -> verify -> (encrypt) -> rotate -> prune -> (offsite copy) -> heartbeat.
# Retention: KEEP_DAILY (7), KEEP_WEEKLY (4, taken on Sundays), KEEP_MONTHLY (6, taken on the 1st).
set -euo pipefail

BACKUP_DIR="${BACKUP_DIR:-/backups}"
MONGODB_URI="${MONGODB_URI:?MONGODB_URI is required}"
KEEP_DAILY="${KEEP_DAILY:-7}"
KEEP_WEEKLY="${KEEP_WEEKLY:-4}"
KEEP_MONTHLY="${KEEP_MONTHLY:-6}"
DUMP_BIN="${DUMP_BIN:-mongodump}"          # overridable for tests
TODAY="${BACKUP_TODAY:-$(date -u +%F)}"     # overridable for tests
STAMP="${TODAY}_$(date -u +%H%M%S)"

log() { echo "[backup $(date -u +%FT%TZ)] $*"; }
heartbeat() { [ -n "${HEARTBEAT_URL:-}" ] && curl -fsS -m 10 "${HEARTBEAT_URL}?status=$1&msg=$2" >/dev/null || true; }
fail() { log "FAILED: $*"; heartbeat down "$(echo "$*" | tr ' ' '+')"; exit 1; }

if [ -z "${BACKUP_PASSPHRASE:-}" ] && [ "${ALLOW_UNENCRYPTED_BACKUPS:-false}" != "true" ]; then
  fail "BACKUP_PASSPHRASE is not set. Backups contain personal data, so they must be encrypted. Set BACKUP_PASSPHRASE in .env (or ALLOW_UNENCRYPTED_BACKUPS=true for a throw-away test)."
fi

mkdir -p "$BACKUP_DIR/daily" "$BACKUP_DIR/weekly" "$BACKUP_DIR/monthly"

prune() { # prune <dir> <keep>
  local dir="$1" keep="$2"
  ls -1t "$dir" 2>/dev/null | tail -n +"$((keep + 1))" | while read -r f; do rm -f -- "$dir/$f"; log "pruned $dir/$f"; done
}

# ---- 1. dump
tmp="$BACKUP_DIR/daily/.hostel-$STAMP.tmp"
log "dumping database"
"$DUMP_BIN" --uri="$MONGODB_URI" --archive="$tmp" --gzip >/dev/null 2>&1 || fail "mongodump exited with an error"

# ---- 2. verify: a readable, non-empty gzip stream
[ -s "$tmp" ] || fail "dump is empty"
gzip -t "$tmp" 2>/dev/null || fail "dump failed the integrity check (gzip -t)"

# ---- 3. encrypt (strongly recommended: backups contain personal data)
final="$BACKUP_DIR/daily/hostel-$STAMP.archive.gz"
if [ -n "${BACKUP_PASSPHRASE:-}" ]; then
  final="$final.enc"
  openssl enc -aes-256-cbc -pbkdf2 -iter 200000 -salt -pass env:BACKUP_PASSPHRASE -in "$tmp" -out "$final" || fail "encryption failed"
  rm -f "$tmp"
else
  mv "$tmp" "$final"
  log "WARNING: BACKUP_PASSPHRASE is not set, the backup is NOT encrypted"
fi
log "created $(basename "$final") ($(du -h "$final" | cut -f1))"

# ---- 4. weekly (Sunday) and monthly (1st) copies
[ "$(date -u -d "$TODAY" +%u)" = "7" ] && cp -- "$final" "$BACKUP_DIR/weekly/" && log "weekly copy kept"
[ "$(date -u -d "$TODAY" +%d)" = "01" ] && cp -- "$final" "$BACKUP_DIR/monthly/" && log "monthly copy kept"

# ---- 5. prune
prune "$BACKUP_DIR/daily" "$KEEP_DAILY"
prune "$BACKUP_DIR/weekly" "$KEEP_WEEKLY"
prune "$BACKUP_DIR/monthly" "$KEEP_MONTHLY"

# ---- 6. offsite copy (rclone remote, e.g. "b2:hostel-backups" or "r2:hostel-backups")
if [ -n "${RCLONE_REMOTE:-}" ]; then
  log "copying to $RCLONE_REMOTE"
  rclone sync "$BACKUP_DIR" "$RCLONE_REMOTE" --transfers 2 --quiet || fail "offsite copy failed"
fi

heartbeat up OK
log "done"
