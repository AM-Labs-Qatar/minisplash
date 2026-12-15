# Booking confirmation

The confirmation page shows a customer that Mini Splash received the booking and the card payment, and it shows the booking reference.

## Sub-features

- `done-confirmed` shows the heading `Booking confirmed` after payment.
- `done-reference` shows `Booking reference` and an `MS-` id.
- `done-payment` shows `Card online` and `Payment received`.
- `done-invoice` offers the invoice on the same page.

## How to get to it (user POV)

- Finish Book Mini Play and follow the redirect to `/book/mini/done/MS-…`.
- There is no separate navigation link to a confirmation before a booking exists.

## Driving it with verify.mjs

Preconditions:

- Doctor reports `http://127.0.0.1:4181`, a live pid, and marker `dev`.
- The customer can complete Book Mini Play on this instance.

- **Complete a booking.** Follow every step in `booking.md`. Run `node .cursor/skills/verify-minisplash/scripts/verify.mjs drive done`.
- **Land on the confirmation.** The URL matches `/book/mini/done/MS-`. The heading reads `Booking confirmed`.
- **Read the receipt.** The page shows `Booking reference`, `Card online`, and `Payment received`.
- **Proof.** The command writes `.verify/evidence/done/done.png`, `.verify/evidence/done/done.aria.txt`, and `.verify/evidence/done/state.json`. The booking id on the page matches the booking, invoice, and `Card online` ledger row in `.verify/club.db`.

## Gotchas

- An invalid or expired confirmation link shows `Booking unavailable` instead of `Booking confirmed`. That page is not a successful payment.
- `Demo booking confirmed` is a different heading. This launch expects `Booking confirmed`.
- Do not open a done URL from another run. The reference has to exist in this file database.
