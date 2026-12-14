# Staff sign-in

Staff sign-in lets a crew member enter a username and password and open the staff desk.

## Sub-features

- `staff-form` shows the username and password form.
- `staff-submit` signs in with an account that already exists in this database.
- `staff-desk` leaves the login page for the staff desk after a successful sign-in.

## How to get to it (user POV)

- Open `/staff/login`.
- Read the heading `Staff sign-in` and the line `Manage bookings, packages and availability.`
- Fill `Username` and `Password`, then choose `Sign in`.

## Driving it with verify.mjs

Preconditions:

- Doctor reports `http://127.0.0.1:4181`, a live pid, and marker `dev`.
- The file database already contains the staff account you will type.

- **Open the form.** Visit `/staff/login`. The heading reads `Staff sign-in`. The fields are `Username` and `Password`. The button reads `Sign in`.
- **Sign in.** Fill those fields with an account that exists in `.verify/club.db`, then choose `Sign in`. The browser leaves `/staff/login` for the staff desk.
- **Proof.** A screenshot and an ARIA snapshot show the desk, and a second read shows that the same staff account exists in the file database.
- **This launch.** Run `node .cursor/skills/verify-minisplash/scripts/verify.mjs drive staff-sign-in`. The command exits with the unmet precondition below. That exit is a failed journey, not a passed sign-in.

## Gotchas

- This file-database launch does not seed a staff account. Demo crew exists only when the app is started with an empty database URL. Do not point the launch at a remote database to borrow accounts.
- Do not treat a visible login form as a successful sign-in.
- Do not invent a password in the helper to force this journey green.
