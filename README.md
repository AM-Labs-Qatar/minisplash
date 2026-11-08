# Mini Splash

One Next.js app serves the customer booking site and the staff desk. Import this repository into one Vercel project. Set the project root directory to the repository root so Vercel builds the Next.js app.

The booking flow is a demo. Customers pick a package, a date, and party details, then simulate a Sadad success or decline. The app sends no payment request and stores no card number.

Staff sign in, then edit availability, packages, and booking status. Cancelling a booking releases its inventory hold.

## Run the app

Install dependencies, then start the dev server.

```bash
npm ci
npm run dev
```

Open http://127.0.0.1:3000. Without `TURSO_DATABASE_URL`, the app keeps club data in memory for that process. Set the staff variables below before you open `/staff/login`.

To check the production build locally, run `npm run build`, then `npm start`.

## Set environment variables

Copy `.env.example` to `.env.local`. Replace the placeholders. Do not commit real values.

| Name | Role |
| --- | --- |
| `TURSO_DATABASE_URL` | LibSQL URL for the club database. Omit it to use in-memory data. |
| `TURSO_AUTH_TOKEN` | Token for a remote Turso database. Required when the URL is remote. |
| `STAFF_USERNAME` | Staff sign-in name. Used with `STAFF_PASSWORD` unless the hash below is set. |
| `STAFF_PASSWORD` | Staff sign-in password. |
| `STAFF_CREDENTIAL_SHA256` | Optional 64-character hex SHA-256 of `username:password`. When this is valid hex, it replaces the username and password pair. |

Dahneem sets the real Turso database and the staff values on the Vercel project. This repository only ships placeholders.
