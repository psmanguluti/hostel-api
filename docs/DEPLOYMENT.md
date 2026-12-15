# Deployment (Hostinger VPS, Docker Compose)

## 1. First run (development or staging)

```bash
cp .env.example .env            # then set JWT_ACCESS_SECRET (32+ chars) and ADMIN_PASSWORD
docker compose up -d --build
docker compose logs -f api      # watch migrations run, then "API listening"
```

- API: http://localhost:3001/api/v1/health/ready
- Swagger UI: http://localhost:3001/api/docs
- MinIO console: http://localhost:9001 (user and password from `.env`, default minioadmin)

Sign in as `ADMIN_EMAIL` with `ADMIN_PASSWORD`. The seeded admin **must change the password** at first login
(`mustChangePassword: true` is returned by `POST /auth/login`; use `POST /auth/change-password`).

## 2. Production checklist

| Item | Action |
|---|---|
| Secrets | Strong `JWT_ACCESS_SECRET`, `ADMIN_PASSWORD`, MinIO keys. Never commit `.env`. |
| HTTPS | Put Caddy (or Nginx) in front: only ports 80, 443 and SSH open on the VPS firewall |
| MongoDB | Enable authentication and a keyfile for the replica set; do **not** publish port 27017; use a least-privilege user in `MONGODB_URI` |
| MinIO / S3 | Do not publish 9000 publicly except through the proxy; set `S3_PUBLIC_ENDPOINT` and `S3_PUBLIC_BASE_URL` to the public HTTPS address |
| CORS | `CORS_ORIGINS` = exact web app origin(s) |
| Swagger | `SWAGGER_ENABLED=false` or restrict `/api/docs` at the proxy |
| Migrations | Keep `MIGRATIONS_AUTO_RUN=true` for a single API container, or run `npm run migration:up:prod` as a release step |
| Proxy headers | The API trusts one proxy hop (`trust proxy`), so rate limits and audit see the real client IP |
| Backups | `docker compose --profile backup up -d` (see section 3): encrypted nightly dumps, 7 daily / 4 weekly / 6 monthly, offsite copy, monthly restore test |
| Payments | `PAYMENT_PROVIDER=khusa` is **required** in production (the app refuses to start with the mock). Register the webhook URL, keep `KHUSA_WEBHOOK_SECRET` secret, allow-list Khusa's IPs at the proxy if they publish them. See `docs/PAYMENTS-KHUSA.md` |
| Two-factor | Have every super admin and finance user enable it (`POST /auth/2fa/setup`); set a dedicated `ENCRYPTION_KEY` |
| Messages | Set `SMTP_*` and `SMS_GATEWAY_*`; until then messages are only logged |
| Time | Containers run in UTC; the hostel time zone is the setting `app.timezone` (Africa/Blantyre) |
| Monitoring | Uptime Kuma on `/api/v1/health/live` and `/api/v1/health/ready` |
| Images | `npm install` once and commit `package-lock.json` so `npm ci` is reproducible |

## 3. Backups

Start the backup service (set `BACKUP_PASSPHRASE` in `.env` first; the service refuses to start without it; keep a copy of that passphrase somewhere safe, **without it the backups cannot be restored**):

```bash
docker compose --profile backup up -d --build
docker compose logs -f backup
```

What it does every night at `BACKUP_HOUR_UTC` (default 01:00 UTC = 03:00 in Malawi):

1. `mongodump` the database to a compressed archive and **verify** it (non-empty, `gzip -t`)
2. **encrypt** it (AES-256, PBKDF2) when `BACKUP_PASSPHRASE` is set
3. keep **7 daily**, **4 weekly** (Sundays) and **6 monthly** (1st of the month) copies; prune the rest
4. **copy offsite** with `rclone sync` when `RCLONE_REMOTE` is set (Backblaze B2, Cloudflare R2, another VPS...)
5. report success or failure to an Uptime Kuma push monitor (`HEARTBEAT_URL`); a failure is also visible in the logs

On the 15th of each month it also **restore-tests** the newest backup into a throw-away database (`RESTORE_TEST=false` to disable). Run it by hand any time:

```bash
docker compose exec backup restore-test.sh
```

Configure the offsite remote without a config file, for Backblaze B2 for example:

```
RCLONE_REMOTE=b2:hostel-backups
RCLONE_CONFIG_B2_TYPE=b2
RCLONE_CONFIG_B2_ACCOUNT=<keyId>
RCLONE_CONFIG_B2_KEY=<applicationKey>
```

(add these to the `backup` service environment). **Pictures** live in the object storage: use an external provider with versioning
(B2, R2) or replicate the MinIO bucket; they are not part of the MongoDB dump.

Restoring after a disaster (new server): start MongoDB, then
`openssl enc -d -aes-256-cbc -pbkdf2 -iter 200000 -pass env:BACKUP_PASSPHRASE -in hostel-<date>.archive.gz.enc | mongorestore --archive --gzip --drop`
and start the API (migrations bring the schema up to date). Targets: data loss up to 24 hours (RPO), back in service within 4 hours (RTO).

## 3b. Running more than one API container

Safe by design: migrations are guarded by a lock, scheduled jobs take a cluster lock, payment webhooks are idempotent, and
invoice and ledger updates are atomic. Put the containers behind the proxy; nothing else needs sharing except MongoDB and the object storage
(use `STORAGE_DRIVER=s3`, not `local`, when running several).

## 4. Updating

```bash
git pull && docker compose up -d --build api
```
Migrations run automatically on boot; the old container keeps serving until the new one is healthy
(add `deploy.update_config` or a proxy health check if you need zero downtime).
