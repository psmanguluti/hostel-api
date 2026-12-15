# Payments and the Khusa integration

## How a payment works

```
student                API                         Khusa
  | POST /payments/initiate  |                       |
  |------------------------->| create Payment (initiated, unique reference PAY-2026-000123)
  |                          | POST /payments  ----->|
  |                          |<---- checkout_url ----|   Payment -> pending
  |<-- { checkoutUrl } ------|                       |
  | ... pays on Khusa's page ...                     |
  |                          |<--- signed webhook ---|   verify signature over the RAW body
  |                          | record event id (duplicates are ignored)
  |                          | check amount + currency match
  |                          | Payment -> successful   (only ONE caller can win this step)
  |                          | ledger credit, apply to invoices, receipt number, notifications
  | GET /payments/by-reference/PAY-2026-000123  (poll to show the result on the return page)
```

Safety rules built in (all covered by tests in `payment-logic.spec.ts`):

- **Idempotent**: every webhook event id is stored; a repeated delivery does nothing.
- **Exactly once**: the move to `successful` is an atomic compare-and-set; two simultaneous webhooks cannot book the money twice.
- **Signature first**: unsigned or wrongly signed webhooks get 401 and change nothing.
- **Amount check**: a "successful" event whose amount or currency differs from ours puts the payment `under_review` instead of crediting it.
- **Late success**: if the gateway reports success after we marked the attempt expired or failed, the money is still accepted (flagged `late_success`).
- **Never undone**: a later "failed" event cannot reverse money that is already in.
- **Missed webhooks**: a job asks the gateway about payments still pending after 2 minutes; attempts expire after `payments.expiryMinutes`.
- **Reconciliation**: nightly (and on demand, `POST /payments/reconciliation/run`) the gateway settlement report is compared with our payments; differences are listed and payments the webhook missed are healed automatically.
- **No card data** ever reaches this system: payers pay on the gateway's page.

## Offline payments and refunds

- Cash, bank deposit and cheque payments are recorded by staff (`POST /payments/offline`) and, by default, need approval by a **different** person (`payments.offlineApprovalRequired`).
- Refunds are requested by one person and approved by another (`payments.refundApprovalRequired`). Approval calls the gateway refund API (or is marked done manually for offline payments), reverses the invoice allocation, and posts a ledger debit.

## ⚠ The Khusa API contract is ASSUMED

The real Khusa documentation has not been supplied yet, so the adapter follows a typical REST + webhook contract.
**Everything that depends on Khusa's field names is in one file:** `src/modules/payments/infrastructure/khusa.mapping.ts`
(request body, status names, webhook body, signature header). The HTTP calls are in `khusa.provider.ts`.

Assumed contract:

| Step | Assumption |
|---|---|
| Auth | `Authorization: Bearer <KHUSA_API_KEY>` |
| Create | `POST {KHUSA_BASE_URL}/payments` with `reference, amount, currency, description, customer, return_url, callback_url` returns `{ id, checkout_url, status }` |
| Status | `GET /payments/{id}` returns `{ status, amount, currency }` |
| Refund | `POST /payments/{id}/refunds` with `{ amount, reason, reference }` |
| Settlement | `GET /settlements?date=YYYY-MM-DD` returns `{ data: [{ reference, id, amount, currency, status, fee }] }` |
| Webhook | `POST` to `/api/v1/payments/webhooks/khusa`, header `x-khusa-signature` = hex HMAC-SHA256 of the raw body with `KHUSA_WEBHOOK_SECRET`; body `{ event_id, id, reference, status, amount, currency }` |
| Statuses | paid/success/completed → successful; failed/declined → failed; cancelled → cancelled; expired → expired; anything unknown → pending (never paid) |

### When the Khusa documentation arrives

1. Compare each row of the table above with the documentation and edit `khusa.mapping.ts` (and `khusa.provider.ts` paths).
2. Extend `payment-logic.spec.ts` ("khusa mapping" block) with a real sample webhook body and signature from their sandbox.
3. Set `PAYMENT_PROVIDER=khusa`, `KHUSA_BASE_URL`, `KHUSA_API_KEY`, `KHUSA_WEBHOOK_SECRET`; register `https://<your-api>/api/v1/payments/webhooks/khusa` as the webhook URL in the Khusa dashboard.
4. Test end to end in their sandbox: success, failure, cancel, abandoned (expiry), duplicate webhook, wrong amount, refund.
5. Check the question list below with Khusa.

Questions to ask Khusa: sandbox access; supported methods (mobile money, cards, bank); amounts in whole kwacha or tambala; webhook retry policy and signature scheme; partial refunds; settlement report format and timing; fees (and who pays); transaction limits; IP addresses to allow-list.

## Trying it without Khusa (`PAYMENT_PROVIDER=mock`)

```bash
# 1. a student has an invoice (from an accepted booking); start a payment
curl -X POST $API/payments/initiate -H "Authorization: Bearer $STU" -H 'Content-Type: application/json' -d "{\"invoiceIds\":[\"$INVOICE\"],\"amount\":416250}"
#    => { reference: "PAY-2026-000001", status: "pending", checkoutUrl: ... }

# 2. pretend the gateway confirmed it (works only when PAYMENT_PROVIDER=mock and NODE_ENV is not production)
curl -X POST $API/payments/mock/PAY-2026-000001/complete -H "Authorization: Bearer $STU" -H 'Content-Type: application/json' -d '{"status":"successful"}'

# 3. the invoice is now partly paid, the booking confirmed once enough is paid, a receipt exists
curl $API/payments/by-reference/PAY-2026-000001 -H "Authorization: Bearer $STU"
curl $API/payments/$PAYMENT_ID/receipt -H "Authorization: Bearer $STU"
```
