# Mini Splash verification map

This directory is the maintained source for verifying the user-facing behavior of Mini Splash. Read the index before driving the app, then use the matching feature file as the recipe.

## Baseline preconditions

- Launch Mini Splash with `node .cursor/skills/verify-minisplash/scripts/verify.mjs launch`.
- The instance serves `http://127.0.0.1:4181` with `APP_ENV=dev`.
- Club data is the file `.verify/club.db`, and its `env_marker` row is `dev`.
- Launch raises on-hand stock in `.verify/club.db` so Mini Play has an Available date. Do not point this launch at a remote database.
- Run `node .cursor/skills/verify-minisplash/scripts/verify.mjs doctor` and require the recorded pid, port 4181, and marker `dev`.
- Never drive an instance that was not started by this verification run.

## Driving conventions

- Start every recipe from the baseline state unless its preconditions say otherwise.
- Prefer ARIA roles and accessible names over CSS selectors or DOM position.
- Treat every command as literal. Keep quoted names and flags unchanged.
- Run browser journeys through `node .cursor/skills/verify-minisplash/scripts/verify.mjs drive <feature>`.
- Leave `.verify/evidence` in place during cleanup. The scratch database is removed.

## Proof and skip reporting

- Capture the user action and the resulting state, not only the final screen.
- UI proof includes an ARIA snapshot and a screenshot with the Mini Splash confirmation visible.
- Mutation proof includes a second read of the booking, invoice, and ledger from `.verify/club.db`.
- Record the feature id and entry point used with every artifact.
- Report an unreachable path with the attempted command and the unmet precondition.
- Do not report a skipped entry point as verified through a different path.

## Feature entry contract

Each feature file starts with an H1 title and one paragraph describing the user-visible behavior. It then uses exactly four H2 sections in this order.

1. `Sub-features` lists short IDs with one line for each behavior.
2. `How to get to it (user POV)` lists every user entry point.
3. `Driving it with verify.mjs` starts with `Preconditions:` and uses labeled bullets that pair each user action with an exact command and observable result.
4. `Gotchas` lists traps that can waste or invalidate a verification run.

Keep implementation details out of the map. Name only user paths, stable handles, required state, commands, and observable proof.

## Features

- [Book Mini Play](./booking.md) covers the public wizard from the date through payment and the stored booking.
- [Booking confirmation](./done.md) covers the done page a customer reaches after payment.
- [Staff sign-in](./staff-sign-in.md) covers the staff login form. The file-database launch does not seed a staff account.
