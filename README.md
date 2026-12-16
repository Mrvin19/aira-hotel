# AIRA HOTEL

AIRA HOTEL is a hotel reservation and operations system. Website and
staff-assisted reservations share one inventory and reservation engine.

## Stack

- Next.js 16.5.0, React 19, and TypeScript
- Tailwind CSS 4
- Prisma ORM 7 with Laragon MySQL 8.0.30 through Prisma's MariaDB driver adapter
- Better Auth for staff authentication
- Zod for environment validation and Vitest for unit tests

The V1 reservation channels are `WALK_IN`, `PHONE`, and `WEBSITE`. They are
handled by one reservation service and one MySQL room-type inventory ledger.

## Brand color tokens

The shared AIRA HOTEL color tokens are defined in `src/app/globals.css` and
exposed to Tailwind through `@theme inline`. Use these tokens in component
styles instead of adding local color literals:

- Emerald: `--brand-emerald` (`#0F5C45`); Tangerine: `--brand-tangerine` (`#F28C28`)
- Page background: `--page-background` (`#F5F7F5`); surface: `--surface`
- Primary text: `--text-primary` (`#252B28`); secondary text: `--text-secondary` (`#68736D`)
- Subtle border: `--border-subtle` (`#E3EAE5`); muted surface: `--surface-muted` (`#EDF3EF`)

Use the separate `--status-*` tokens for semantic states. Tangerine on white
does not provide sufficient contrast for text, so primary buttons use the
Emerald background and white foreground. Guest email markup uses a matching
inline Emerald value for email-client compatibility with inline styles.

The public and staff surfaces follow a white-first 70:20:10 balance. Tangerine
is reserved for small highlights and secondary emphasis. Mobile bottom
navigation uses Emerald and white only.

## Local setup

1. Install dependencies with `npm install`.
2. Copy `.env.example` to `.env` and enter local-only values. Do not commit
   `.env` or share its contents.
3. Ensure the Laragon MySQL service is running and `aira_hotel` exists.
4. Apply pending migrations with `npm run db:migrate:deploy` (or use
   `npm run db:migrate` when intentionally creating a development migration).
5. Start the application with `npm run dev`.

Prisma Client generation runs after dependency installation. To run it manually,
use `npm run db:generate`. Migrations are additive: the auth schema contains
Better Auth and staff RBAC tables; the Phase D migration adds room types,
reservations, per-night capacity and allocation, guests, room blocks, audit
events, and public booking rate limits.

## Staff authentication and access

Staff sign-in is available at `/staff/login`. Public sign-up remains disabled.
Better Auth stores database-backed sessions for up to eight hours, refreshes
them during use, and does not use a client-side session cache for server
authorization. Signing out revokes the current session; inactive or unassigned
staff profiles are denied and their remaining sessions are revoked when
detected.

The staff role is stored in the separate `StaffProfile` table, not in user
profile input or session claims. Server-side guards read the current Better Auth
session and the staff profile for every protected request. The permission
matrix is centralized in `src/server/auth/permissions.ts`:

| Role | Permission scope |
|---|---|
| `ADMIN` | Dashboard, staff provisioning, room directory/mapping, reservations, payment/refund operations, reports, housekeeping, and maintenance |
| `MANAGER` | Dashboard and read-only reports, revenue, occupancy, reservation summaries, and room performance; report export |
| `FRONT_DESK` | Dashboard, reservation management, check-in/out, and offline payment recording |
| `HOUSEKEEPING` | Dashboard, housekeeping task updates, and maintenance reporting |

Managers receive no staff, payment, refund, or system configuration controls.
Front Desk does not receive expense-management permission. Housekeeping does
not receive financial permissions or unnecessary guest-management permission.
Unlisted permissions are denied by default. Staff navigation is only a
convenience; server route and operation checks remain authoritative.
Unimplemented hotel-settings, availability, guest-directory, invoice, refund,
expense, inventory, and audit-log screens are not exposed as active navigation
or module routes.

An administrator can provision accounts from `/staff/admin/staff`. The
operation validates the role/status server-side, uses Better Auth's password
hashing, and records an append-only provisioning event without recording the
password. No credentials are returned or logged.

No administrator is created automatically. For a database with no existing
`ADMIN` profile, run `npm run auth:bootstrap-admin` once with
`AIRA_BOOTSTRAP_ADMIN_CONFIRM=CREATE_INITIAL_ADMIN`,
`AIRA_BOOTSTRAP_ADMIN_NAME`, `AIRA_BOOTSTRAP_ADMIN_EMAIL`, and
`AIRA_BOOTSTRAP_ADMIN_PASSWORD` supplied through a secure, temporary local
environment. Enter the password with a hidden terminal prompt. The initial
Admin bootstrap accepts 8–128 characters; ordinary staff provisioning retains
its 12–128-character minimum. Do not put the password in `.env`, command
history, or logs; unset the variables after provisioning. The script refuses
to run without the explicit confirmation and refuses to create another initial
administrator when an `ADMIN` profile already exists.

Role dashboards and staff modules are access-controlled. Reservation
management is available from the Reservations module to ADMIN and FRONT_DESK;
MANAGER can see reservation summaries without guest names or contact details.
HOUSEKEEPING cannot access reservation operations.

## Public website

The public pages live in the `(public)` route group: home, about, rooms and
room details, facilities, gallery, contact, promotions, and reviews. Room
pricing, capacity, room counts, and breakfast benefits share one source in
`src/features/rooms/data.ts`.

The homepage date form and `/booking` page use database-backed availability and
the shared reservation engine. The website and Front Desk allocate the same
room-type capacity; Front Desk submissions are recorded as `WALK_IN` or
`PHONE`. A reservation snapshots room type, nightly rate, breakfast benefit,
per-room guest count, total, dates, and every room-night allocation. Its initial
status is always `PENDING_PAYMENT`. The Phase E payment service handles
Midtrans and eligible offline payments; only verified settlement confirms a
reservation.

Website booking responses contain only the reservation reference and
non-personal summary. Guest names and contact details are not returned by the
public API. Guest booking lookup and detail access require email OTP; the
provider integration needs local email credentials and sender configuration.
Additional breakfast pricing is still unset, so paid breakfast add-ons are
unavailable. Hotel-specific tax and service-charge policies have not been
defined and are not added by the booking engine.

The `/kiosk` route uses the same reservation form and booking service, creates
`WALK_IN` holds, and clearly distinguishes payment preferences from verified
payments. The selected kiosk preference is stored separately from payment
status and shown to Front Desk staff; it never creates or confirms a payment.
Apply the reservation payment-preference migration before deploying this
version. Public and staff headers link to the staff login; guest bookings do
not require staff accounts. The homepage facilities use the approved facility
assets in a touch- and mouse-draggable carousel.

Original horizontal and icon SVG brand marks are in
`public/images/aira/brand/` and `src/app/icon.svg`. The same lockup is used by
the public site, staff workspace, login, and kiosk.

## Shared inventory and operational limits

-   The four approved room types and their base inventory/rates are seeded into
  `room_types` by additive migrations.
- Missing `room_type_night_capacity` rows are created lazily within the booking
  transaction. The engine locks parent room-type rows in sorted ID order, then
  locks all capacity rows in sorted room-type/date order. This parent mutex
  also serializes first-time creation of capacity rows under MySQL
  `REPEATABLE-READ`. A unique `(roomTypeId, stayDate)` key and database check
  constraint guard the counters.
- Website, walk-in and phone bookings use the same transaction. Multi-room
  booking either allocates all rooms/nights or rolls back. The transaction
  snapshots current rates and benefits; payment collection is handled
  separately by the payment service.
- `rooms` supports later physical room mapping, but no room numbers or room
  type mappings are seeded because that mapping has not been approved.
  Physical room-night blocks require a mapped room and update the same
  room-type capacity ledger. Same-day booking is only available from 14:00 WIB
  and only against active, mapped rooms marked `READY` and `INSPECTED`, with no
  room-night block; with no ready room mapping it remains unavailable.
- Public endpoints require a same-origin request and use persistent,
  HMAC-address-keyed rate limits. Production must run behind a trusted proxy
  that overwrites `X-Forwarded-For` or `X-Real-IP`; these headers must not be
  accepted from untrusted clients. Request body size is bounded.
- Pending holds expire after 30 minutes. Run
  `npm run reservations:expire` as a one-shot worker. Configure an OS/hosting
  scheduler to invoke it regularly in production; no in-memory timer is used.
  Availability searches and booking creation also expire due holds that overlap
  the requested room types and stay dates before calculating inventory.
  Expiry locks room types and capacities in the same order as booking,
  conditionally transitions only due `PENDING_PAYMENT` reservations, and
  releases allocations once. Confirmed reservations are never expired.
- Technical input limits are 60 rooms per reservation and 90 nights. They
  bound the size of one atomic database transaction, not a hotel cancellation
  or stay policy.

The fourteen approved AIRA hotel photography assets are WebP files in
`public/images/aira/`. The public experience uses those originals unchanged;
visual room concepts, pool, and fitness center remain labelled as concepts
where appropriate.

## Phase E payment operations

Midtrans Snap is configured only through server environment variables:
`MIDTRANS_SERVER_KEY`, `MIDTRANS_IS_PRODUCTION=false` for sandbox or `true`
for production, and optional `MIDTRANS_MERCHANT_ID`. Never expose the server
key, commit it, or place it in a `NEXT_PUBLIC_*` variable.

For sandbox verification, configure a Midtrans Sandbox server key locally and
keep `MIDTRANS_IS_PRODUCTION=false`. The Sandbox integration is not considered
live-verified until a real Sandbox transaction and signed webhook are tested.
Do not enable production mode as part of local or QA testing.

The public payment endpoint creates a Snap transaction only for an active
`PENDING_PAYMENT` reservation and always sends the server-side reservation
total to Midtrans. The Midtrans webhook verifies HMAC-SHA512 signature,
provider order, gross amount, hold eligibility, and reservation status before
confirming a reservation. Browser success, Snap token creation, and duplicate
notifications are not proof of settlement. Payments received after expiry are
marked expired and never return inventory or confirm the reservation.

Front Desk and Admin may record verified offline payments (`CASH`,
`BANK_TRANSFER`, or `QRIS_MANUAL`) only while the reservation hold is active.
The offline amount must equal the reservation total. Admin may record a refund
request, but no refund is executed automatically because the refund policy,
approval chain, and provider procedure have not been approved.

Run `npm run reservations:expire` regularly to expire holds and reconcile their
pending payment attempts. Midtrans webhook events, offline payment records,
refund requests, and payment/reservation transitions are stored in append-only
audit tables. Database-backed data is authoritative; payment UI fields are not.

Guest booking lookup, cancellation, and checkout OTP delivery use the email
provider settings `EMAIL_PROVIDER=resend`, `RESEND_API_KEY`, and `EMAIL_FROM`
with a verified sender domain. Keep the API key server-side and out of source
control. `EMAIL_PROVIDER=test` is for isolated tests only; it does not send
email. When no live provider is configured, OTP delivery is unavailable and
must not be treated as production-ready. OTP challenges are time-limited and
single-use; delivery remains unverified until a real provider delivery test.

## Validation

- `npm run lint`
- `npm run typecheck`
- `npm run test:unit` runs unit tests without loading `.env` or connecting to
  MySQL.
- `npm run test:integration` runs MySQL integration tests only when
  `TEST_DATABASE_URL` points to a local database named `aira_hotel_test`.
  Integration tests never fall back to `DATABASE_URL`.
- `npm run test:all` and `npm test` run both suites; integration testing fails
  clearly when its dedicated database is not configured.
- `npm run test:integration` uses destructive fixture cleanup only within the
  validated test database. It never creates or drops a database automatically.
- `npm run db:smoke`
- `npm run auth:smoke`
- `npm run build`

### Preparing the isolated test database

Create a separate empty `aira_hotel_test` database manually in Laragon's
database administration tool. Do not point tests at `aira_hotel` and do not
run a database reset command. Set `TEST_DATABASE_URL` in the local process
environment to its MySQL connection URL; never commit the URL. For example,
the URL format is `mysql://<user>:<password>@127.0.0.1:3306/aira_hotel_test`.

Apply the project migrations to the test database explicitly before running
integration tests. In PowerShell, set `NODE_ENV` to `test` and set
`TEST_DATABASE_URL` to the test connection before invoking
`npx prisma migrate deploy --config prisma.config.ts`; in test mode Prisma
configuration accepts only the validated `TEST_DATABASE_URL`. Then run
`npm run test:integration`. No test script creates, resets, or drops a
database.

The database and auth smoke commands require the environment and local MySQL
schema described above. They perform read-only queries.

For a focused UPrak demonstration procedure, see [docs/DEMO.md](./docs/DEMO.md).
The presentation outline is available in [docs/PRESENTASI-UPRAK.md](./docs/PRESENTASI-UPRAK.md).
