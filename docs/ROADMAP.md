# Roadmap

## Built and unit tested

Platform: configuration, auto migrations, dynamic settings, roles and permissions, per-hostel data scope, auth with
refresh-token rotation and two-factor, audit log, health, rate limiting, Docker, Swagger, scheduled jobs.

Catalogue: hostels, rooms, pictures with EXIF removal and thumbnails, packages, rule-based pricing with preview and what-if.

Accommodation: applications, offers with expiry, waiting list that fills freed beds, bookings, check-in and check-out
with condition photos, damage billing and deposit settlement, transfers, cancellation fees.

Money: invoices with instalments, late fees and reminders, student ledger, online payments through a gateway port
(Khusa adapter and mock), offline payments with four-eyes approval, refunds, reconciliation, receipts.

Residential life: complaints and faults with photos and SLAs, visitors with passes and blacklist, leave, notices, reviews.

Insight: occupancy, income, arrears ageing, complaints, faults and application funnel reports with CSV export.

Messages: in-app, e-mail (SMTP) and SMS (HTTP gateway) from editable templates.

Operations: encrypted nightly backups with retention, restore test, optional offsite copy.

## Before go-live (you must do these)

1. **Khusa**: get the API documentation and sandbox, adapt `khusa.mapping.ts`, run the sandbox test list in `docs/PAYMENTS-KHUSA.md`.
2. **First real build**: `npm install`, `npm run build`, `npm test`, fix any version-specific compile issues, commit `package-lock.json`.
3. **End-to-end tests against a real MongoDB** for the flows below (the pure rules are tested; the database wiring is not yet):
   apply, offer, accept, pay, confirm, check in, check out; payment webhook duplicates and races; refund; complaint with photo.
4. Penetration test and dependency audit; production hardening in `docs/DEPLOYMENT.md`.
5. Set real prices, packages, categories, templates and workflows through the settings and pricing APIs.

## Next

- Parent / guardian accounts: linked students, pay and view fees, approve leave.
- Meals, laundry and utilities billing (settings flags exist; meter readings and allowances).
- PDF and Excel exports and scheduled report e-mails.
- Asset register, housekeeping schedules, preventive maintenance.
- BullMQ worker for notifications and exports at higher volume.
- Web push notifications; live status updates (server-sent events).
- Webhook for third parties (accounting, access-control systems).

## Known limitations

- Price differences when moving a student to a different room category are not adjusted automatically (use invoice adjustments).
- Gateway refunds reported as "pending" are treated as accepted; finance confirms them in reconciliation.
- The deposit refund due at check-out becomes credit on the student account; finance pays it out with a payment refund.
- Reports read the live collections; for very large data volumes add a reporting replica or pre-aggregated collections.
- Refund requests are a read-modify-write on the payment (fine for manual finance work, not for bulk automation).
