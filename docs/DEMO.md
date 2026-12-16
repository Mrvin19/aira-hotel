# AIRA HOTEL UPrak Demo

## Run locally

1. Start Laragon MySQL and ensure database `aira_hotel` is available.
2. Copy `.env.example` to `.env` locally. Do not commit secrets.
3. Run `npm install`.
4. Run `npm run db:migrate:deploy`.
5. Run `npm run dev`.

Before a live demo, use a local demo database, confirm the operator approves
any room-directory changes, and run the test suite. Do not reset or seed over
an existing database.

## Main demonstration

1. Open the public booking page and search for a future stay.
2. Create a reservation hold.
3. Use Midtrans Sandbox only if sandbox credentials and webhook delivery are
   configured. Otherwise, an authorized Front Desk user can record an exact
   offline payment; this is an audited operational action.
4. Assign an operational-ready physical room.
5. Check in at 14:00 WIB or provide early-check-in approval.
6. Check out at 12:00 WIB or provide late-check-out approval.
7. Complete housekeeping task transitions to INSPECTED.
8. Open Manager dashboard and reports for a selected Jakarta date period.
9. Export CSV as an authorized Manager or Admin.

Payment verification must complete before a reservation can be checked in.
Booking lookup requires an email OTP, which cannot be demonstrated until email
delivery is configured.

## Room directory demonstration

Open Rooms as Admin. Confirm bulk generation for 101–112, 201–212,
301–312, 401–412, and 501–512. This creates UNASSIGNED rooms only.
No room type distribution is assumed. The operation is idempotent.
Do not bulk-generate against an operational database without operator approval.
After generation, map only the room types approved by the hotel operator.
Existing rooms are preserved. The booking/inventory room-type counts are not
changed by this directory operation.

The Room directory UI now accepts mapping rules by full floor or within-floor
room-number ranges rather than 60 separate type selectors. It displays the
resulting per-room draft, per-type totals, uncovered rooms, and a full preview
before confirmation. A commit requires the approved distribution (Superior
20, Deluxe 18, Executive 12, Junior Suite 10), rejects overlaps/incomplete
coverage, and rejects type changes for rooms with active confirmed/check-in
assignments. Confirm only after the hotel operator approves the preview.

## Roles

- Admin: staff, room, reservation, payment/refund request, report, maintenance,
  and housekeeping oversight.
- Manager: dashboard and read-only reports; reservation summaries exclude guest
  contact details.
- Front Desk: reservations, room assignment, check-in/check-out, offline payment.
- Housekeeping: task cleaning and inspection, maintenance reporting.

Hotel settings, availability, guest-directory, invoice, standalone refund,
expense, inventory, and audit-log screens are not implemented and are hidden
from the active staff navigation. Do not present them as available functions.

## Architecture and data overview

- App Router pages in `src/app/(public)` serve the guest site; protected staff
  pages live in `src/app/(staff)`. JSON endpoints are under `src/app/api`.
- Domain behavior is organized in `src/features`; server-only authorization,
  database access, reservations, payments, guest access, operations, and reports
  are in `src/server`.
- Prisma with MySQL stores staff identities/roles, room types and nightly
  inventory, reservations and guest details, payment/refund/audit records,
  physical room assignments and stay records, housekeeping tasks, and
  maintenance reports.
- Inventory counters and lifecycle transitions are database-backed. Reports
  aggregate those records; they do not depend on sample data. Migrations are
  additive and this runbook does not reset or delete database content.

## External configuration

- Midtrans Sandbox requires `MIDTRANS_SERVER_KEY` and related local environment settings.
- Guest OTP email delivery requires a configured Resend provider and verified sender.
- Browser Snap and real email delivery are blocked until these external credentials/configurations exist.
- Never place secrets in chat, source code, command history, or `.env` committed to Git.

## Demo account and data preparation

- A previous check of the development database found one active Admin profile
  and no active Manager, Front Desk, or Housekeeping profiles. Recheck the
  database before presenting; an authorized Admin must provision any missing
  demo roles through Staff accounts.
- Browser login and route-permission checks for all four roles were run using
  isolated test-database fixtures. This did not verify real staff credentials
  or production accounts.
- Do not reset or change any password to prepare the demo. Account credentials
  are supplied and handled locally by the operator.
- Use a disposable local demo database for bookings, payments, and room
  lifecycle actions. A demo-name/email convention can help staff identify
  records, but there is no dedicated demo-fixture tagging or cleanup command.
- Do not remove reservation/payment/operations rows directly in SQL; keep
  audit and lifecycle history intact. If records must be cleared, use a fresh
  local demo database prepared by the operator rather than deleting
  transactions.
- Room generation and room-type mapping require operator approval and an
  Admin session; neither has been run as part of this QA.

## Known limitations

- Midtrans browser Sandbox and real webhook delivery require external credentials.
- Email OTP delivery requires a real email provider.
- No no-show cutoff or final late/early fee policy has been implemented.
- Housekeeping task assignment/assignee management is not exposed yet.
- Admin audit-log and system-configuration screens are not available.
- Operating profit is not calculated because operating expense data is unavailable.
- Real staff credentials, Midtrans Sandbox transactions/webhooks, and live
  email delivery remain unverified. Test fixtures and provider mocks are not
  substitutes for those integrations.
