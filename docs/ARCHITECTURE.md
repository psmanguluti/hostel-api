# Architecture

## Clean architecture, applied pragmatically

Every feature is a Nest module with four layers. **Dependencies point inwards only.**

```
presentation  ->  application  ->  domain  <-  infrastructure
(controllers)     (services,        (entities,   (Mongoose schemas,
                   DTOs)             repository   repository adapters,
                                     ports,       storage providers)
                                     pure rules)
```

| Layer | Contains | May import |
|---|---|---|
| `domain/` | Entities (plain classes), repository **ports** (abstract classes), pure business logic (`pricing-engine.ts`, `workflow.ts`, `setting.registry.ts`) | nothing from Nest or MongoDB |
| `application/` | Services (use cases) and DTOs with validation and Swagger metadata | domain |
| `infrastructure/` | Mongoose schemas, `Mongo*Repository` adapters, `LocalStorageProvider`, `S3StorageProvider` | domain |
| `presentation/` | Controllers: HTTP, permissions, Swagger tags only. No business logic | application |

Why it matters here:

- **Swap technology without touching rules.** Storage is a port (`StorageProvider`) with local and S3 adapters;
  the Khusa payment gateway will be another port with Khusa and mock adapters.
- **Test the important parts without a database.** The pricing engine, workflow engine, settings validation and the
  migration runner are pure and covered by unit tests that run in milliseconds.
- **Consistency.** Every module looks the same, so new modules (bookings, invoices, payments, visitors...) are copy and adapt.

## Folder layout

```
src/
  main.ts                 bootstrap: security, versioning, validation, migrations, Swagger
  app.module.ts           wiring + global guards (throttle, JWT, permissions) and interceptors
  config/                 typed configuration + environment validation
  common/                 shared kernel: guards, filters, decorators, base repository, workflow engine, counters
  database/
    database.module.ts    MongoDB connection (autoIndex disabled, indexes come from migrations)
    migrations/           runner, service and files/ (one file per migration)
    cli.ts                npm run migration:status | up | down | create
  modules/
    settings/  roles/  users/  auth/          platform (2FA, scope, dynamic settings)
    media/  hostels/  rooms/                  catalogue with pictures and thumbnails
    packages/  pricing/                       configurable packages and price rules
    bookings/                                 applications, offers, waiting list, bookings, check-in/out, transfers
    invoices/  payments/                      invoices, student ledger, Khusa gateway, refunds, reconciliation
    complaints/  faults/                      service desk with photos and SLAs
    visitors/  leave/  notices/  reviews/     residential life
    notifications/                            in-app, e-mail and SMS from templates
    reports/                                  dashboards and CSV exports (read model)
    jobs/                                     scheduled work with cluster-safe locks
    audit/  health/                           operations
```

## Request pipeline

1. `helmet`, CORS, request id
2. `ThrottlerGuard` (rate limit per IP; stricter on login/register)
3. `JwtAuthGuard` (verifies the access token; public routes may still send one)
4. `PermissionsGuard` (`@RequirePermissions(...)`, wildcard aware: `*`, `complaints:*`)
5. `ValidationPipe` (whitelist, rejects unknown fields, converts types)
6. Controller -> service -> repository
7. `AuditInterceptor` records every POST/PUT/PATCH/DELETE (secrets redacted) into an append-only collection
8. `AllExceptionsFilter` returns one error format; hides internals in production

## Modules talk through services and events

Modules call each other only through exported services, never through each other's repositories. Two flows are
decoupled with events (`@nestjs/event-emitter`) so that no module has to import its own consumer:

| Event | Emitted by | Handled by |
|---|---|---|
| `invoice.payment_applied` | invoices | bookings: confirms the booking once the required share is paid |
| `bed.released` | bookings | bookings (applications): offers the free bed to the waiting list |
| `payment.succeeded` | payments | (available for future listeners, e.g. accounting export) |

## Money model

- Amounts are whole currency units (integers). Pricing, instalments, late fees and refunds are pure functions with tests.
- The **student ledger** is append-only. Balance > 0 means the student owes, < 0 means credit. Each entry stores the
  balance after it; the balance moves with an atomic `$inc`, so parallel payments never lose an update.
- Invoices use optimistic concurrency (`rev`) and retry, so two payments applied at the same moment cannot corrupt an invoice.
- A booking's invoice records which version of every pricing rule and of the package produced each line.

## Who can see what (data scope)

Staff are limited to their assigned hostels (`PUT /users/{id}/hostels`). Roles listed in `access.globalRoles`
(default: `super_admin`, `finance_officer`) act on every hostel. The scope travels in the access token and is applied
in every list, detail and action of bookings, invoices, payments, complaints, faults, visitors, leave, notices and
reports. Students only ever see their own records. Secure by default: a warden with no assigned hostel sees none.

## Scheduled jobs

`jobs/` runs (UTC): every 5 min: poll pending payments, expire unpaid bookings and unaccepted offers; every 15 min: SLA
breach alerts, publish scheduled notices, expire visitor passes; nightly: late fees, payment reminders, auto-close
resolved complaints, waiting-list offers, payment reconciliation. Each job takes a Mongo lock first, so several API
containers never duplicate work. `JOBS_ENABLED=false` switches them off on a node.

## Security decisions

- Passwords: Argon2id. Account lockout and password policy are settings.
- Two-factor (TOTP, RFC 6238 tested): secrets encrypted with AES-256-GCM, each code usable once, hashed one-time recovery codes; roles in `auth.twoFactorRequiredRoles` are told to set it up at login.
- Access token 15 min (JWT). Refresh tokens are random, stored **hashed**, rotated on every use, with
  **reuse detection** (a replayed old token revokes the whole login family).
- Permissions are embedded in the access token; role edits apply at the next refresh (max 15 min).
- Pictures: private by default, short-lived signed URLs; only staff pictures of hostels and rooms are public.
  File type and size are checked against settings both before upload and after (on confirm).
- Anonymous complaints hide the reporter from everyone without `complaints:read-identity`; sensitive categories are
  invisible without `complaints:read-sensitive`; unknown and forbidden complaints both answer 404.
- Query inputs are typed by DTOs, so operator injection such as `?status[$ne]=x` is rejected.
- Price previews are **indicative**: real charges must be recalculated server side from stored data.

## Data

MongoDB with string references (ids stored as strings) and embedded sub-documents where they are always read
together (beds in a room, messages and status history in a complaint). Indexes are created by migration
`20260101000001_create_indexes`; Mongoose `autoIndex` is off so production never builds indexes by surprise.
Use a replica set (even single node) so transactions are available for payments and the ledger in the next phase.

## Migrations

Files in `src/database/migrations/files/<timestamp>_<name>.ts` export `{ up, down }`. On startup (before the server
listens) the runner takes a lock in `migrations_lock`, applies pending files in order, and records them in
`migrations_changelog`. Several instances can start together safely; a crashed process's lock expires after 10
minutes. Disable with `MIGRATIONS_AUTO_RUN=false` and run `npm run migration:up:prod` as a deploy step instead.

## Not built yet (see ROADMAP.md)

Parent/guardian portal, meals/laundry/utilities billing, asset and housekeeping registers, a message queue for very
high volumes (BullMQ), PDF/Excel exports (CSV exists), the real Khusa field mapping (needs their documentation).
