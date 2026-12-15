# API walkthrough

Everything below can also be done in Swagger UI (`/api/docs`, click **Authorize** and paste the access token).
`$API` = `http://localhost:3001/api/v1`. Responses are JSON; errors always look like
`{ statusCode, error, message, path, timestamp, requestId }`.

## 1. Sign in as admin and change the seeded password

```bash
TOKEN=$(curl -s $API/auth/login -H 'Content-Type: application/json' \
  -d '{"identifier":"admin@hostel.local","password":"ChangeMe123!"}' | jq -r .accessToken)

curl -X POST $API/auth/change-password -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' \
  -d '{"currentPassword":"ChangeMe123!","newPassword":"A-Much-Better-Passw0rd"}'
# this signs out every session: log in again to get a fresh $TOKEN
```

## 2. Create a hostel and its pictures

```bash
HOSTEL=$(curl -s -X POST $API/hostels -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' -d '{
  "name":"Lilongwe Campus Hostel","genderPolicy":"mixed","address":"Area 3, Lilongwe",
  "facilities":["Wi-Fi","Laundry","Study room","24h security"],
  "rules":["Quiet hours 22:00 to 06:00"],"blocks":[{"name":"Block A","floors":4}]}' | jq -r .id)
```

**Uploading a picture is three steps** (works the same for hostel, room, complaint and fault pictures):

```bash
# 1. ask for an upload URL
R=$(curl -s -X POST $API/media/upload-url -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' \
  -d "{\"ownerType\":\"hostel\",\"ownerId\":\"$HOSTEL\",\"fileName\":\"front.jpg\",\"mimeType\":\"image/jpeg\",\"size\":$(stat -c%s front.jpg),\"visibility\":\"public\"}")
ASSET=$(echo $R | jq -r .assetId); URL=$(echo $R | jq -r .upload.url)

# 2. send the bytes straight to storage (MinIO/S3 or the local driver), not through the API
curl -X PUT "$URL" -H 'Content-Type: image/jpeg' --data-binary @front.jpg

# 3. confirm, then attach to the hostel gallery and make it the cover
curl -X POST $API/media/$ASSET/confirm -H "Authorization: Bearer $TOKEN"
curl -X POST $API/hostels/$HOSTEL/gallery -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' -d "{\"mediaIds\":[\"$ASSET\"]}"
curl -X PUT  $API/hostels/$HOSTEL/cover   -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' -d "{\"mediaId\":\"$ASSET\"}"
curl -X PATCH $API/hostels/$HOSTEL/status -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' -d '{"status":"published"}'
```

The public pages (no token needed): `GET /hostels` (cards with cover), `GET /hostels/{slug}` (overview with the gallery),
`GET /hostels/{id}/room-types` (types with free beds and pictures), `GET /hostels/{id}/rooms?category=double&availableOnly=true`.

## 3. Rooms

```bash
# Block A, floors 1 to 4, 20 rooms per floor => 101..120, 201..220, ...
curl -X POST $API/hostels/$HOSTEL/rooms/bulk -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' \
  -d '{"block":"Block A","floorFrom":1,"floorTo":4,"roomsPerFloor":20,"category":"double","amenities":["Desk","Wardrobe"]}'
# Room pictures: same 3-step upload with ownerType "room", then POST /rooms/{id}/images {"mediaIds":[...]}
```

## 4. Packages and prices

```bash
PKG=$(curl -s -X POST $API/packages -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' -d "{
  \"code\":\"standard-double\",\"name\":\"Standard Double\",\"hostelIds\":[\"$HOSTEL\"],\"roomCategories\":[\"double\"],
  \"inclusions\":[{\"code\":\"wifi\",\"label\":\"Wi-Fi\"}],
  \"addOns\":[{\"code\":\"meals\",\"label\":\"Full-board meals\"},{\"code\":\"laundry\",\"label\":\"Weekly laundry\"}],
  \"billingOptions\":[{\"period\":\"semester\",\"label\":\"Per semester\"}]}" | jq -r .id)

# prices are RULES (see docs/CONFIGURATION.md)
curl -X POST $API/pricing/rules -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' -d "{
  \"code\":\"rent_double_semester\",\"label\":\"Rent: double room, semester\",\"kind\":\"charge\",\"component\":\"base_rent\",
  \"recurring\":true,\"priority\":10,\"packageId\":\"$PKG\",
  \"conditions\":[{\"field\":\"roomCategory\",\"op\":\"eq\",\"value\":\"double\"},{\"field\":\"billingPeriod\",\"op\":\"eq\",\"value\":\"semester\"}],
  \"effect\":{\"type\":\"fixed\",\"amount\":450000}}"
# ...add rules for meals (conditions: addOns includes "meals"), registration fee, deposit, early-booking discount

curl -X PATCH $API/packages/$PKG/status -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' -d '{"status":"active"}'

# live price (public): the student sees this while choosing
curl -X POST $API/pricing/preview -H 'Content-Type: application/json' -d "{
  \"packageId\":\"$PKG\",\"hostelId\":\"$HOSTEL\",\"roomCategory\":\"double\",\"billingPeriod\":\"semester\",
  \"addOns\":[\"meals\"],\"startDate\":\"2027-02-01\",\"instalmentPlan\":\"50_30_20\"}"
```

## 5. A student reports a problem with a picture

```bash
curl -X POST $API/auth/register -H 'Content-Type: application/json' \
  -d '{"fullName":"Chikondi Banda","email":"chikondi@example.com","password":"Str0ngPassw0rd"}'
STU=$(curl -s $API/auth/login -H 'Content-Type: application/json' -d '{"identifier":"chikondi@example.com","password":"Str0ngPassw0rd"}' | jq -r .accessToken)

# picture: 3-step upload with "ownerType":"fault" (no ownerId yet), then:
curl -X POST $API/faults -H "Authorization: Bearer $STU" -H 'Content-Type: application/json' -d "{
  \"hostelId\":\"$HOSTEL\",\"roomId\":\"$ROOM\",\"category\":\"plumbing\",\"description\":\"Bathroom tap is leaking\",
  \"attachmentIds\":[\"$FAULT_PHOTO\"]}"
# => refNo FLT-2026-000001, priority and SLA from the category, status "reported"

# a complaint works the same way ("ownerType":"complaint"), with optional "anonymous": true
curl -X POST $API/complaints -H "Authorization: Bearer $STU" -H 'Content-Type: application/json' -d "{
  \"hostelId\":\"$HOSTEL\",\"category\":\"noise\",\"subject\":\"Loud music after midnight\",
  \"description\":\"Room 214 plays loud music every night after midnight.\",\"anonymous\":true}"
```

Staff then work it through the **configurable workflow**. Every complaint and fault returns
`availableTransitions`, the moves *you* may make right now:

```bash
curl -X POST $API/complaints/$ID/transition -H "Authorization: Bearer $WARDEN" -H 'Content-Type: application/json' \
  -d '{"to":"acknowledged"}'
curl -X POST $API/complaints/$ID/messages -H "Authorization: Bearer $WARDEN" -H 'Content-Type: application/json' \
  -d '{"body":"Internal: speak to room 214 tonight","internal":true}'      # hidden from the student
curl -X POST $API/complaints/$ID/transition ... -d '{"to":"resolved","note":"Warned the residents"}'
curl -X POST $API/complaints/$ID/rating -H "Authorization: Bearer $STU" ... -d '{"stars":5}'  # student, once resolved
```

For faults: `PATCH /faults/{id}/assign` (auto-moves to `assigned`), `POST /faults/{id}/work-log`, transitions
`in_progress`, `completed`; the student can `verified` or `reopened`.

## 6. Apply, get a bed, pay, move in, move out

```bash
# --- the student applies (priced from the stored profile; no free bed = waiting list automatically)
APP=$(curl -s -X POST $API/applications -H "Authorization: Bearer $STU" -H 'Content-Type: application/json' -d "{
  \"hostelId\":\"$HOSTEL\",\"packageId\":\"$PKG\",\"roomCategory\":\"double\",\"billingPeriod\":\"semester\",
  \"startDate\":\"2027-02-01\",\"addOns\":[\"meals\"],\"instalmentPlan\":\"50_30_20\"}" | jq -r .id)

# --- the accommodation officer reviews and offers a bed (a chosen one, or the first suitable free bed)
curl -X POST $API/applications/$APP/transition -H "Authorization: Bearer $OFFICER" -H 'Content-Type: application/json' -d '{"to":"under_review"}'
curl -X POST $API/applications/$APP/offer -H "Authorization: Bearer $OFFICER" -H 'Content-Type: application/json' -d '{}'
#   the bed is reserved and the student is notified; unaccepted offers expire (applications.offerHours) and the bed goes to the waiting list

# --- the student accepts: booking + invoice are created from a fresh, trusted price
curl -X POST $API/applications/$APP/accept -H "Authorization: Bearer $STU"
#   => { application, booking: { status: "pending_payment", holdExpiresAt }, invoice: { number, total, instalments[] } }

# --- the student pays the first instalment online (see docs/PAYMENTS-KHUSA.md); once enough is paid the booking is confirmed automatically
curl -X POST $API/payments/initiate -H "Authorization: Bearer $STU" -H 'Content-Type: application/json' -d "{\"invoiceIds\":[\"$INVOICE\"],\"amount\":416250}"

# --- move-in day: check-in with condition photos (3-step upload with ownerType "booking")
curl -X POST $API/bookings/$BOOKING/check-in -H "Authorization: Bearer $OFFICER" -H 'Content-Type: application/json' \
  -d '{"items":["2 beds","wardrobe","desk"],"keyNumber":"A-214","photoIds":["<mediaId>"]}'

# --- move-out: damages are billed, the deposit is settled, the bed is freed (and offered to the waiting list)
curl -X POST $API/bookings/$BOOKING/check-out -H "Authorization: Bearer $OFFICER" -H 'Content-Type: application/json' \
  -d '{"damages":[{"description":"Cracked window pane","amount":15000}],"keysReturned":true}'
#   => checkOut.settlement: { depositPaid: 50000, damagesTotal: 15000, refundDue: 35000, stillOwed: 0 }
```

Finance paying back a deposit or a cancellation refund:

```bash
curl -X POST $API/payments/$PAYMENT/refunds -H "Authorization: Bearer $FINANCE1" -H 'Content-Type: application/json' -d '{"amount":35000,"reason":"Deposit refund after check-out"}'
curl -X POST $API/payments/$PAYMENT/refunds/$REFUND/approve -H "Authorization: Bearer $FINANCE2"   # a second person approves
```

Offline payments (cash or bank slip): `POST /payments/offline` by one person, `POST /payments/{id}/approve` by another.

## 7. Visitors, leave, notices, reviews

```bash
# a resident registers a visitor and shows the pass code at the gate
curl -X POST $API/visitors -H "Authorization: Bearer $STU" -H 'Content-Type: application/json' -d '{"visitorName":"Mary Phiri","purpose":"Family visit","expectedAt":"2026-12-12T14:00:00Z"}'
curl -X POST $API/visitors/check-in -H "Authorization: Bearer $SECURITY" -H 'Content-Type: application/json' -d '{"passCode":"K7M2-Q9XB","idNumber":"AB123456"}'
#   checks the time window, visiting hours (visitors.rules), and the blacklist

# leave: rules from leave.rules (max nights, notice, blackout dates), approval workflow from leave.workflow
curl -X POST $API/leave -H "Authorization: Bearer $STU" -H 'Content-Type: application/json' -d '{"type":"weekend","from":"2026-12-18T15:00:00Z","to":"2026-12-20T18:00:00Z","destination":"Home, Mzuzu"}'

# a notice for one hostel's students, e-mail/SMS/in-app as the template says
curl -X POST $API/notices -H "Authorization: Bearer $WARDEN" -H 'Content-Type: application/json' -d "{\"title\":\"Water off Saturday\",\"body\":\"08:00 to 12:00\",\"hostelIds\":[\"$HOSTEL\"],\"audienceRoles\":[\"student\"]}"
curl -X POST $API/notices/$NOTICE/publish -H "Authorization: Bearer $WARDEN"

# after staying: review the hostel (public average shown on the hostel cards)
curl -X POST $API/reviews -H "Authorization: Bearer $STU" -H 'Content-Type: application/json' -d "{\"bookingId\":\"$BOOKING\",\"rating\":5,\"comment\":\"Clean and quiet\"}"
```

## 8. Management views

```bash
curl "$API/reports/occupancy"                          -H "Authorization: Bearer $MANAGER"
curl "$API/reports/income?from=2026-12-01&to=2027-01-01"  -H "Authorization: Bearer $FINANCE1"
curl "$API/reports/arrears?detail=true&format=csv"     -H "Authorization: Bearer $FINANCE1" -o arrears.csv
curl "$API/reports/complaints"                         -H "Authorization: Bearer $MANAGER"   # volume, resolution hours, SLA %, rating
```

## 9. Two-factor authentication (finance and admins)

```bash
curl -X POST $API/auth/2fa/setup  -H "Authorization: Bearer $TOKEN"                       # => { secret, otpauthUrl } scan in an authenticator app
curl -X POST $API/auth/2fa/enable -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' -d '{"code":"123456"}'  # => 10 recovery codes (shown once)
# from then on login needs the code:
curl -X POST $API/auth/login -H 'Content-Type: application/json' -d '{"identifier":"admin@hostel.local","password":"...","otp":"123456"}'
```

## 10. Staff scope and useful extras

- Limit a warden to their hostels: `PUT /users/{id}/hostels {"hostelIds":["..."]}` (roles in `access.globalRoles` see all hostels)
- `GET /notifications`, `GET /notifications/unread-count`, `PUT /notifications/preferences`: the student's inbox
- `GET /complaints?overdue=true` and `GET /faults?overdue=true&priority=urgent`: what is past its SLA
- `GET /audit?path=/api/v1/pricing&from=2026-12-01`: who changed prices
- `GET /settings/definitions`, `PUT /settings/{key}`: change behaviour without redeploying
- `GET /health/live`, `GET /health/ready`: for Docker and uptime monitors
