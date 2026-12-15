# Hostel Management System: API

NestJS + MongoDB backend with **clean architecture**, **automatic database migrations**, **Swagger docs** and a
**configuration-first design** (settings, workflows, custom fields and pricing rules are data, not code).

| Area | What is included |
|---|---|
| Platform | Typed config + env validation, **auto migrations** with lock, **dynamic settings** (global and per hostel), RBAC, **per-hostel data scope** for staff, audit log, health checks, rate limiting, **scheduled jobs** with cluster locks |
| Auth | Register, login (email or phone), Argon2id, lockout, refresh-token rotation with reuse detection, **two-factor (TOTP + recovery codes)** |
| Catalogue | Hostels, rooms (bulk create, beds, availability), **pictures** through signed uploads (local disk or S3/MinIO/R2/B2) with **EXIF removal, resizing and thumbnails** |
| Pricing | Packages, add-ons, **rule-based pricing engine** (rent, fees, deposits, discounts, tax, pro-rata, instalments), live price preview and what-if simulation |
| Accommodation | **Applications**, bed offers with expiry, **waiting list** that fills freed beds (gender-aware), **bookings**, check-in/out with **condition photos**, damage billing, **deposit settlement**, transfers, cancellation fees |
| Money | **Invoices** with instalments, late fees and reminders, **student ledger**, **online payments (Khusa adapter + mock)**, offline payments and refunds with four-eyes approval, **reconciliation**, receipts |
| Service desk | **Complaints** (anonymous, sensitive, SLA, internal notes, rating) and **fault reporting** (work orders, cost), with **photos** and **configurable workflows** |
| Residential life | **Visitors** (pass codes, visiting hours, blacklist), **leave/exeat**, **notices**, **reviews** |
| Messages | In-app, e-mail and SMS from editable templates; per-user channel preferences |
| Reports | Occupancy, income, arrears ageing, complaints, faults, application funnel, all with **CSV export** |
| Operations | Docker, **encrypted nightly backups** with retention, restore test and offsite copy, Swagger |

## Quick start

```bash
cp .env.example .env     # set JWT_ACCESS_SECRET (32+ chars) and ADMIN_PASSWORD
docker compose up -d --build
```

| URL | What |
|---|---|
| http://localhost:3001/api/docs | **Swagger UI** (OpenAPI JSON at `/api/docs-json`) |
| http://localhost:3001/api/v1/health/ready | Health |
| http://localhost:9001 | MinIO console (pictures) |

On first start the migrations create indexes, default roles, default settings and the admin account
(`ADMIN_EMAIL` / `ADMIN_PASSWORD`, password change forced at first login).

Without Docker: run MongoDB as a replica set (`mongod --replSet rs0`, then `rs.initiate()`), set `MONGODB_URI` in `.env`, then
`npm install && npm run start:dev`. Use `STORAGE_DRIVER=local` to keep pictures on disk.

> **Honest status.** This code was written and checked without internet access, so `npm install` and
> `nest build` have not been run against the real packages, and nothing has run against a real MongoDB yet.
> What *is* verified: all money, pricing, workflow, allocation, token, signature and scheduling **rules are pure
> functions with 97 unit tests (18 suites) that pass**, the migration runner and backup script were exercised with fakes, and the
> whole code base was type-checked against stand-in types. Expect a short round of small fixes on the first
> `npm install && npm run build && npm test`; then run the end-to-end checklist in docs/ROADMAP.md before go-live.
> **The Khusa field mapping is an assumption** until their API documentation is supplied (docs/PAYMENTS-KHUSA.md).

## Documentation

| File | Content |
|---|---|
| [docs/API-WALKTHROUGH.md](docs/API-WALKTHROUGH.md) | Step by step with curl: hostel, pictures, rooms, packages, prices, complaints, faults |
| [docs/CONFIGURATION.md](docs/CONFIGURATION.md) | Every setting (generated from code), custom fields, pricing rule language |
| [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) | Layers, folder layout, request pipeline, security decisions, migrations |
| [docs/PAYMENTS-KHUSA.md](docs/PAYMENTS-KHUSA.md) | How payments work, safety rules, the assumed Khusa contract and how to adapt it |
| [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) | Docker, production checklist, backups and restore, scaling out |
| [docs/ROADMAP.md](docs/ROADMAP.md) | What is built, what you must do before go-live, what is next |

## Migrations (automatic)

Pending migrations run **before the server starts listening**, guarded by a lock so several instances can start together.

```bash
npm run migration:status          # [x] applied / [ ] pending
npm run migration:create add_visitors_indexes   # new file in src/database/migrations/files
npm run migration:up | migration:down [steps]
MIGRATIONS_AUTO_RUN=false         # only warn about pending ones; run migration:up:prod as a deploy step
```

A migration is one file exporting `{ up, down }` that receives the native MongoDB `db`, the environment and a logger.

## Adding a feature module

Copy a small module such as `packages/` and keep the layers: `domain` (entity + repository port), `application`
(service + DTOs), `infrastructure` (schema + Mongo adapter), `presentation` (controller). Add its indexes in a new
migration, its permissions in `common/auth/permissions.ts`, and any new behaviour switches in
`settings/domain/setting.registry.ts` so they become configurable automatically.

## Tests

```bash
npm test      # jest: pricing, invoices, payments, workflows, settings, migrations, TOTP, allocation, visitors, leave, notices, reports...
```

## Roles seeded

`super_admin` (everything), `hostel_manager`, `warden`, `accommodation_officer`, `finance_officer`, `maintenance`,
`security`, `student`, `parent`. Edit or add roles with `/api/v1/roles` (permission catalogue: `GET /roles/permissions`).
