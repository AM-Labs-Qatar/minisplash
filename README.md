# Mini Splash

One Next.js app serves the customer booking site and the staff desk. Import this repository into one Vercel project. Set the project root directory to the repository root so Vercel builds the Next.js app.

Customers book a package and pay by card. `APP_ENV=dev` uses an in-process mock. `APP_ENV=prod` uses Sadad. They receive an invoice on the ledger. Staff sign in to manage availability, packages, inventory, bookings, and invoices.

## Run the app

Install dependencies, then start the dev server.

```bash
npm ci
npm run dev
```

Open http://127.0.0.1:3000. Set `APP_ENV` to `dev`. Without `TURSO_DATABASE_URL`, the app keeps club data in memory for that process. Set the staff variables below before you open `/staff/login`.

To check the production build locally, run `npm run build`, then `npm start`.

## Set environment variables

Copy `.env.example` to `.env.local`. Replace the placeholders. Do not commit real values.

| Name | Role |
| --- | --- |
| `APP_ENV` | `dev` or `prod`. Startup refuses a missing value or a database marker that differs. Dev uses the in-process mock. Prod uses Sadad when the three Sadad variables below are set, and refuses checkout when any of them is empty. |
| `TURSO_DATABASE_URL` | LibSQL URL for the club database. Omit it to use in-memory data. |
| `TURSO_AUTH_TOKEN` | Token for a remote Turso database. Required when the URL is remote. |
| `STAFF_USERNAME` | Staff sign-in name. Used with `STAFF_PASSWORD` unless the hash below is set. |
| `STAFF_PASSWORD` | Staff sign-in password. |
| `STAFF_CREDENTIAL_SHA256` | Optional 64-character hex SHA-256 of `username:password`. When this is valid hex, it replaces the username and password pair. |
| `STAFF_PAYMENTS_DISABLED` | When `true`, blocks staff invoice/ledger writes. |
| `STAFF_STOCK_DISABLED` | When `true`, blocks staff stock count/resolve writes. |
| `PAYMENT_DEPOSIT_PERCENT` | Optional 1–100. Amount charged at checkout (default 100). |
| `SADAD_MERCHANT_ID` | Sadad merchant id. Required in prod. Leave empty in dev. |
| `SADAD_SECRET_KEY` | Sadad checksum secret. Required in prod. Leave empty in dev. The server does not send this value to the browser. |
| `SADAD_PUBLIC_ORIGIN` | Public site origin Sadad uses for the callback, such as `https://minisplash.example`. Required in prod. Leave empty in dev. |

Dahneem sets the real Turso database and the staff values on the Vercel project. This repository only ships placeholders.

## Staff accounts and event teams

Sign in with the existing Management account, then open **Users** (`/staff/users`) to create individual accounts. Each account has a name, unique username, password (at least 6 characters, the same rule the form and the server apply), role and active/disabled status. Management can edit accounts, reset passwords and disable access. Account changes invalidate that user's existing sessions while keeping past assignments and records.

| Role | Workspace access | Booking responsibilities |
| --- | --- | --- |
| Management | All pages, Users and Team schedule | Create accounts, assign supervisors/setup members, schedule events and manage all booking operations |
| Event supervisor | My schedule and Bookings (assigned events) | Record event start/end with photos; add remarks and item reports |
| Setup team | My schedule, Bookings (assigned events) and full Inventory management | Check the packing list, record arrival/setup/collection, inspect returns and add remarks; record insurance return status |

Open **Team schedule** (`/staff/schedule`), select an event date, expand **Assigned team**, select the staff and save. Assignments can also be edited on the booking detail page. Multiple people may be assigned to each role. The calendar flags staff assigned to multiple active bookings on the same date; Management should compare delivery/event/collection times. Open the booking to change its scheduled times.

Crew members land on **My schedule** after signing in and only see their assigned bookings. The workflow is packing checklist → arrival → setup → event start with photos → event end with photos → collection → return inspection. Each step records its time and staff member. Both crew roles may attach photos to remarks. Permissions and assignments are checked again inside the database write transaction.

Accounts and assignments persist in the configured Turso database. The local in-memory demo resets when its server process restarts. No separate database migration or predefined crew passwords are required.

Validation: `npm run typecheck`, `npm test`, and `npm run build`. Staff tests cover persisted accounts/assignments, login/session revocation, role restrictions, unassigned-booking privacy and the complete crew handoff.

Local development demo accounts (in-memory only): `setup` and `supervisor`. Their password is `MINISPLASH_DEMO_PASSWORD`, which you set in `.env.local`; staff sign-in stops with a clear error until it is set, and the password is never logged. No password is written out in this repository, tests included: tests use `testPassword()` (`lib/testing/credentials.ts`) and `scripts/scan-client-secrets.mjs` fails on a written-out one. `npm test` fails on all-caps UI text (`lib/copy-rules.test.ts`). Each has two assigned sample bookings. Crew use the same booking detail workspace as management, with actions limited by role. Collection includes an equipment checklist; remarks may identify a specific item.
