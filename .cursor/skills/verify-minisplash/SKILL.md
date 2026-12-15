---
name: verify-minisplash
description: Drive the Mini Splash customer booking web UI in a real browser against a disposable file database. Use after a booking, confirmation, or staff sign-in change, before treating that flow as proven.
---

# Verify Mini Splash

Drive the public booking site the way a customer does. The harness is `node .cursor/skills/verify-minisplash/scripts/verify.mjs`. Read `features/README.md` before a run, then follow one feature file.

## Launch

From the repository root, with dependencies already installed:

```bash
node .cursor/skills/verify-minisplash/scripts/verify.mjs launch
```

The helper sets `APP_ENV=dev` and starts `next dev` on `http://127.0.0.1:4181`. Club data lives in `.verify/club.db`. The helper inserts `environment=dev` into that file only. It refuses to start when `TURSO_DATABASE_URL` is a remote database, and it refuses to start when that file already has a `prod` marker. It does not pass a database token or payment credentials.

A file database does not receive the memory demo's on-hand quantities. After the catalog seed, the helper sets equipment to 10 and consumables to 40 in `.verify/club.db` only. That is what makes a date Available. It never writes those quantities to any other database.

Ready means `GET /book` returns HTTP 200, the page shows `Choose a date`, and a date is marked Available. The helper waits up to three minutes for the first compile, then prints `Ready http://127.0.0.1:4181 APP_ENV=dev marker=dev`. A listening process without that page is not ready.

Launch refuses when pid in `.verify/run.json` is still alive, and when port 4181 is already taken. Do not start a second copy.

## Doctor

```bash
node .cursor/skills/verify-minisplash/scripts/verify.mjs doctor
```

Doctor checks that the recorded process is alive, that it owns port 4181, that `/book` still shows `Choose a date`, that the file marker is `dev`, and that the recorded `APP_ENV` is `dev`. Run it before every drive.

## Drive

```bash
node .cursor/skills/verify-minisplash/scripts/verify.mjs drive booking
```

The booking recipe is in `features/booking.md`. It uses accessible names already on the page. The path is `/book`, an available date, Mini Play, party details, the customer policy checkbox, then Pay. Checkout settles inside the request because the launch passes no payment credentials. The done page shows `Booking confirmed`, `Booking reference`, and `Card online`.

`drive done` follows the same customer path and writes its proof under `.verify/evidence/done`. `drive staff-sign-in` stops with the unmet staff-account precondition in `features/staff-sign-in.md`.

## Evidence

A proof captures the customer action and the stored result. The booking drive writes:

- `.verify/evidence/booking/done.png`
- `.verify/evidence/booking/done.aria.txt`
- `.verify/evidence/booking/state.json`

`state.json` records the feature id, the `/book` entry point, the booking id, date, package, and customer name, the invoice number and total, and the ledger payment method and amount. It must not contain a database URL, a token, or a confirmation secret. The booking id on the page must match the booking row in `.verify/club.db`. The invoice and the `Card online` ledger entry come from that same file.

## Cleanup

```bash
node .cursor/skills/verify-minisplash/scripts/verify.mjs cleanup
```

Cleanup sends `SIGTERM` to the process group recorded in `.verify/run.json`. It deletes `.verify/club.db`, the matching wal and shm files, `.verify/server.log`, and `.verify/run.json`. It leaves `.verify/evidence` in place. `.verify` is gitignored. Do not commit evidence.

## Helpers

The executable helper is `.cursor/skills/verify-minisplash/scripts/verify.mjs`.

```bash
node .cursor/skills/verify-minisplash/scripts/verify.mjs launch
node .cursor/skills/verify-minisplash/scripts/verify.mjs doctor
node .cursor/skills/verify-minisplash/scripts/verify.mjs drive booking
node .cursor/skills/verify-minisplash/scripts/verify.mjs cleanup
```
