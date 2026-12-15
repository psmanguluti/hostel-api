# Configuration guide

Almost nothing in this system is hard coded. There are three layers of configuration:

| Layer | Where | Changed by | Needs restart |
|---|---|---|---|
| **Environment** | `.env` / container environment | DevOps | yes |
| **Settings** | MongoDB `settings` collection, via `PUT /api/v1/settings/{key}` | Administrators | no |
| **Data rules** | Pricing rules, packages, room categories, roles | Managers, finance | no |

## 1. Environment variables

See `.env.example` for the full annotated list. The app validates the environment at startup (Joi) and
refuses to start with a missing `MONGODB_URI`, a short `JWT_ACCESS_SECRET` (< 32 characters), or a missing
`ADMIN_PASSWORD` in production.

## 2. Settings (runtime configuration)

Every setting has a **definition** (type, allowed scopes, default, validation). Values resolve in this order:

1. hostel override (`scope: "hostel"`, `scopeId: <hostelId>`), if the setting allows it
2. global value
3. default from the code registry

```bash
# list every definition
curl -H "Authorization: Bearer $TOKEN" /api/v1/settings/definitions

# change a value globally
curl -X PUT /api/v1/settings/pricing.currency -H "Authorization: Bearer $TOKEN" \
     -H "Content-Type: application/json" -d '{"value":"MWK"}'

# override for ONE hostel (e.g. disable anonymous complaints there)
curl -X PUT /api/v1/settings/complaints.allowAnonymous -H "Authorization: Bearer $TOKEN" \
     -H "Content-Type: application/json" -d '{"value":false,"scope":"hostel","scopeId":"<hostelId>"}'

# remove the override again
curl -X DELETE "/api/v1/settings/complaints.allowAnonymous?scope=hostel&scopeId=<hostelId>" -H "Authorization: Bearer $TOKEN"
```

Values are validated before saving (for example a workflow with a transition to an unknown state, or an
instalment plan that does not total 100 %, is rejected with a clear message). Values are cached for
`SETTINGS_CACHE_TTL_MS` and the cache is cleared on every write.

### What you can configure

- **Feature flags** per hostel: complaints, faults, visitors, leave, meals, laundry, utilities, reviews.
- **Who sees which hostel**: `access.globalRoles` (roles that act on every hostel); everybody else is limited to the hostels assigned to them with `PUT /users/{id}/hostels`.
- **Messages**: `notifications.templates` (subject, body and channels per event, with {{placeholders}}) and `notifications.channels` (switch e-mail, SMS or in-app off globally).
- **Money**: late fees, reminders, instalment plans, refund and offline-payment approval, reference prefixes, payment expiry.
- **Process**: workflows for complaints, faults, applications and leave; offer, hold and cancellation rules for bookings; visitor and leave rules; time zone.
- **Workflows**: `complaints.workflow` and `faults.workflow` define states, allowed moves, who may move
  (permission or "owner"), and whether a note is required. Change the process without code.
- **Categories**: complaint and fault categories with default priority, SLA hours and sensitivity.
- **Custom fields**: `customFields.<hostel|room|complaint|fault|user|package>` add extra validated fields.
- **Room categories**, **password policy**, **lockout**, **upload limits**, **currency**, **rounding**,
  **pro-rata method**, **instalment plans**, **reference prefixes**.

### Custom field definition example

```json
[
  { "key": "has_balcony", "label": "Balcony", "type": "boolean" },
  { "key": "view", "label": "View", "type": "select", "options": ["campus", "street", "garden"], "required": true }
]
```

Send values in the `customFields` object of the entity (`PUT /settings/customFields.room` first). Unknown keys
are dropped and types are checked.

### All settings

### features

| Key | Type | Scopes | Default | Description |
|---|---|---|---|---|
| `features.complaints` | boolean | global, hostel | `true` | Enable the complaints module |
| `features.faults` | boolean | global, hostel | `true` | Enable the faults module |
| `features.visitors` | boolean | global, hostel | `true` | Enable the visitors module |
| `features.leave` | boolean | global, hostel | `true` | Enable the leave module |
| `features.reviews` | boolean | global, hostel | `true` | Enable the reviews module |
| `features.meals` | boolean | global, hostel | `false` | Enable the meals module |
| `features.laundry` | boolean | global, hostel | `false` | Enable the laundry module |
| `features.utilities` | boolean | global, hostel | `false` | Enable the utilities module |

### auth

| Key | Type | Scopes | Default | Description |
|---|---|---|---|---|
| `auth.selfRegistration` | boolean | global | `true` | Allow students to register themselves |
| `auth.requireApproval` | boolean | global | `false` | New self-registered accounts stay pending until approved |
| `auth.passwordPolicy` | json | global | `*(see GET /settings/definitions)*` | Password rules |
| `auth.lockout` | json | global | `{"maxAttempts":5,"lockMinutes":15}` | Account lockout after failed logins |
| `auth.twoFactorRequiredRoles` | json | global | `["super_admin","finance_officer"]` | Roles that must enable two-factor authentication (login reports mustSetupTwoFactor) |

### pricing

| Key | Type | Scopes | Default | Description |
|---|---|---|---|---|
| `pricing.currency` | string | global, hostel | `"MWK"` | Currency code shown on prices and invoices |
| `pricing.rounding` | json | global, hostel | `{"mode":"nearest","unit":1}` | Rounding applied to every price line |
| `pricing.prorationMethod` | string | global, hostel | `"daily"` | daily | weekly | half_month |
| `billing.instalmentPlans` | json | global, hostel | `*(see GET /settings/definitions)*` | Named instalment plans (percentages must total 100) |

### media

| Key | Type | Scopes | Default | Description |
|---|---|---|---|---|
| `media.limits` | json | global | `*(see GET /settings/definitions)*` | Upload limits |
| `media.processing` | json | global | `{"enabled":true,"maxDimension":2000,"thumbWidth":400,"quality":82}` | Picture processing after upload (EXIF removal, resize, thumbnails) |

### rooms

| Key | Type | Scopes | Default | Description |
|---|---|---|---|---|
| `rooms.categories` | json | global, hostel | `*(see GET /settings/definitions)*` | Room categories |

### customFields

| Key | Type | Scopes | Default | Description |
|---|---|---|---|---|
| `customFields.hostel` | json | global, hostel | `[]` | Extra fields captured on a hostel: [{ key, label, type: text|number|boolean|select|date, required, options }] |
| `customFields.room` | json | global, hostel | `[]` | Extra fields captured on a room: [{ key, label, type: text|number|boolean|select|date, required, options }] |
| `customFields.complaint` | json | global, hostel | `[]` | Extra fields captured on a complaint: [{ key, label, type: text|number|boolean|select|date, required, options }] |
| `customFields.fault` | json | global, hostel | `[]` | Extra fields captured on a fault: [{ key, label, type: text|number|boolean|select|date, required, options }] |
| `customFields.user` | json | global, hostel | `[]` | Extra fields captured on a user: [{ key, label, type: text|number|boolean|select|date, required, options }] |
| `customFields.package` | json | global, hostel | `[]` | Extra fields captured on a package: [{ key, label, type: text|number|boolean|select|date, required, options }] |

### complaints

| Key | Type | Scopes | Default | Description |
|---|---|---|---|---|
| `complaints.categories` | json | global, hostel | `*(see GET /settings/definitions)*` | Complaint categories with default priority, SLA hours and sensitivity |
| `complaints.workflow` | json | global, hostel | `*(see GET /settings/definitions)*` | Complaint status workflow |
| `complaints.refPrefix` | string | global | `"CMP"` | Reference number prefix |
| `complaints.allowAnonymous` | boolean | global, hostel | `true` | Allow anonymous complaints |
| `complaints.autoCloseDays` | number | global, hostel | `7` | Resolved complaints close automatically after this many days (0 = never) |

### faults

| Key | Type | Scopes | Default | Description |
|---|---|---|---|---|
| `faults.categories` | json | global, hostel | `*(see GET /settings/definitions)*` | Fault categories with default priority and SLA hours |
| `faults.workflow` | json | global, hostel | `*(see GET /settings/definitions)*` | Fault ticket status workflow |
| `faults.refPrefix` | string | global | `"FLT"` | Reference number prefix |

### access

| Key | Type | Scopes | Default | Description |
|---|---|---|---|---|
| `access.globalRoles` | json | global | `["super_admin","finance_officer"]` | Roles that may act on EVERY hostel. Other staff are limited to the hostels assigned to them. |

### app

| Key | Type | Scopes | Default | Description |
|---|---|---|---|---|
| `app.timezone` | string | global | `"Africa/Blantyre"` | IANA time zone used for visiting hours, curfews and daily jobs |

### applications

| Key | Type | Scopes | Default | Description |
|---|---|---|---|---|
| `applications.workflow` | json | global, hostel | `*(see GET /settings/definitions)*` | Application status workflow |
| `applications.refPrefix` | string | global | `"APP"` | Application reference prefix |
| `applications.offerHours` | number | global, hostel | `48` | Hours a student has to accept an offered bed before it is released |
| `applications.autoWaitlist` | boolean | global, hostel | `true` | Put applicants on the waiting list automatically when no bed is free |

### bookings

| Key | Type | Scopes | Default | Description |
|---|---|---|---|---|
| `bookings.refPrefix` | string | global | `"BKG"` | Booking reference prefix |
| `bookings.holdHours` | number | global, hostel | `72` | Hours an accepted booking may stay unpaid before it is cancelled and the bed released |
| `bookings.minPaidPercentToConfirm` | number | global, hostel | `50` | Percent of the invoice total that must be paid to confirm a booking |
| `bookings.minPaidPercentToCheckIn` | number | global, hostel | `50` | Percent of the invoice total that must be paid before check-in |
| `bookings.freeCancellationDays` | number | global, hostel | `14` | Cancelling at least this many days before the start date is free |
| `bookings.cancellationFeePercent` | number | global, hostel | `10` | Percent of the amount paid that is kept when cancelling late |

### billing

| Key | Type | Scopes | Default | Description |
|---|---|---|---|---|
| `billing.invoicePrefix` | string | global | `"INV"` | Invoice number prefix |
| `billing.lateFee` | json | global, hostel | `*(see GET /settings/definitions)*` | Late fee on overdue instalments |
| `billing.reminders` | json | global, hostel | `{"daysBefore":[3],"daysAfter":[1,7,14]}` | Days before / after the due date when reminders are sent |

### payments

| Key | Type | Scopes | Default | Description |
|---|---|---|---|---|
| `payments.refPrefix` | string | global | `"PAY"` | Payment reference prefix |
| `payments.receiptPrefix` | string | global | `"RCT"` | Receipt number prefix |
| `payments.expiryMinutes` | number | global | `60` | Minutes before an unpaid online payment attempt expires |
| `payments.minAmount` | number | global | `1` | Smallest online payment accepted |
| `payments.refundApprovalRequired` | boolean | global | `true` | Refunds need a second person to approve (four-eyes) |
| `payments.offlineApprovalRequired` | boolean | global | `true` | Cash and bank payments recorded by one person need approval by another |
| `payments.offlineMethods` | json | global | `*(see GET /settings/definitions)*` | Offline payment methods staff can record |

### visitors

| Key | Type | Scopes | Default | Description |
|---|---|---|---|---|
| `visitors.rules` | json | global, hostel | `*(see GET /settings/definitions)*` | Visitor rules |

### leave

| Key | Type | Scopes | Default | Description |
|---|---|---|---|---|
| `leave.workflow` | json | global, hostel | `*(see GET /settings/definitions)*` | Leave request workflow |
| `leave.refPrefix` | string | global | `"LVE"` | Leave reference prefix |
| `leave.rules` | json | global, hostel | `{"maxNights":14,"minNoticeHours":12,"blackoutDates":[]}` | Leave rules (blackoutDates: [{ from, to, reason }]) |

### reviews

| Key | Type | Scopes | Default | Description |
|---|---|---|---|---|
| `reviews.requireStay` | boolean | global | `true` | Only students who stayed at a hostel can review it |

### notifications

| Key | Type | Scopes | Default | Description |
|---|---|---|---|---|
| `notifications.channels` | json | global | `{"email":true,"sms":true,"inapp":true}` | Turn whole channels on or off |
| `notifications.templates` | json | global, hostel | `*(see GET /settings/definitions)*` | Message templates per event: { subject, body, channels }. Use {{placeholders}}. |


## 3. Pricing rules (data, not code)

Prices live in **pricing rules** (`/api/v1/pricing/rules`). A rule says *when* it applies (conditions) and
*what it does* (effect). Examples:

```json
{ "code": "rent_double_semester", "label": "Rent: double room, semester", "kind": "charge",
  "component": "base_rent", "recurring": true, "priority": 10,
  "conditions": [ {"field":"roomCategory","op":"eq","value":"double"},
                  {"field":"billingPeriod","op":"eq","value":"semester"} ],
  "effect": { "type": "fixed", "amount": 450000 } }

{ "code": "early_booking", "label": "Early booking 5%", "kind": "discount", "priority": 50,
  "exclusiveGroup": "benefit",
  "conditions": [ {"field":"bookingDaysAhead","op":"gte","value":30} ],
  "effect": { "type": "percent", "percent": 5, "of": "base_rent" } }

{ "code": "vat", "label": "VAT", "kind": "tax", "priority": 90,
  "effect": { "type": "percent", "percent": 16.5 } }
```

- **kinds**: `charge`, `fee`, `deposit` (refundable), `penalty`, `discount`, `tax`
- **effects**: `fixed`, `percent` (of a component, `@subtotal` or `@taxable`), `perUnit` (e.g. kWh)
- **operators**: `eq ne in nin gt gte lt lte between includes exists`
- **fields** are paths into the context: `roomCategory`, `billingPeriod`, `periods`, `addOns`,
  `bookingDaysAhead`, `student.gender`, `student.nationality`, `student.programme`, `student.level`,
  `student.<anything you send>`, `units.<name>`
- **discounts**: `exclusiveGroup` (only the largest in a group applies), `stackable: false` (only the largest
  non-stackable applies), never more than the subtotal
- **dates**: `effectiveFrom` / `effectiveTo` schedule changes in advance; every edit bumps `version`
- **scope**: set `packageId` and/or `hostelId` to limit a rule, or leave empty for all

Test changes safely with `POST /api/v1/pricing/simulate` (draft rules, nothing saved).
