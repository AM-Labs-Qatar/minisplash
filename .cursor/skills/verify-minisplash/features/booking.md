# Book Mini Play

Book Mini Play lets a customer pick an available date, open the Mini Play package, enter party details, accept the customer policy, pay, and land on a confirmation that matches the stored booking.

## Sub-features

- `booking-date` chooses an available date and opens the package list.
- `booking-package` opens Mini Play and continues through items and add-ons.
- `booking-details` saves the customer, the delivery area, the address, and a delivery pin.
- `booking-pay` accepts the customer policy and pays inside the request.
- `booking-stored` reads the same booking, invoice, and Card online ledger row back from the file database.

## How to get to it (user POV)

- Open `/book`.
- Choose a date marked Available, then choose `See available packages`.
- Open the `Mini Play` package.

## Driving it with verify.mjs

Preconditions:

- Doctor reports `http://127.0.0.1:4181`, a live pid, and marker `dev`.
- Mini Play is listed for the chosen date.
- The launch passed no payment credentials, so Pay settles inside the request.

- **Open the book page.** Visit `/book`. Run `node .cursor/skills/verify-minisplash/scripts/verify.mjs drive booking`. The heading reads `Choose a date`.
- **Choose a date.** Choose the first button whose name ends in `, Available`. The button `See available packages` becomes available.
- **Open Mini Play.** Choose `See available packages`, then the link whose name matches `Mini Play`. The heading reads `Choose your items`.
- **Skip item choices.** Mini Play has no required item groups. Choose `Continue to add-ons`. The heading reads `Add-ons`.
- **Skip add-ons.** Choose `Continue to details`. The heading reads `Party details`.
- **Enter the party.** Fill `Full name` with `Lina Haddad` and `Phone number` with `55551234`.
- **Choose the area.** Choose `Search or choose an area`, fill `Search delivery area` with `Al Sadd`, and choose the button named `Al Sadd`.
- **Enter the address.** Fill `Building No.` with `8`, `Zone` with `54`, and `Street` with `87`.
- **Save a pin.** Choose `Drop a delivery pin`. A status reads `Delivery pin saved.`
- **Review and accept terms.** Choose `Review booking`. The heading reads `Review booking`. Check the checkbox whose name matches `customer policy`.
- **Pay.** Choose `Pay now`. The heading reads `Pay Mini Splash`. Choose the button whose name starts with `Pay `.
- **Confirm.** The URL matches `/book/mini/done/MS-`. The heading reads `Booking confirmed`. The page shows `Booking reference` and `Card online`.
- **Proof.** The command writes `.verify/evidence/booking/done.png`, `.verify/evidence/booking/done.aria.txt`, and `.verify/evidence/booking/state.json`. `state.json` booking id matches the reference on the page. The same file holds an invoice for that booking and a ledger entry whose type is `payment` and whose method is `Card online`.

## Gotchas

- The heading `Add-ons` also matches `Recommended add-ons` unless the name is exact.
- `Drop a delivery pin` needs the browser geolocation permission. The drive grants a Doha pin. Clicking the map is not required.
- Phone `55551234` matches the Qatar mobile pattern. A shorter number stays on the details step.
- The customer policy checkbox is on the review step. Pay stays blocked until it is checked.
- A confirmation screen without the matching invoice and ledger row in `.verify/club.db` is not proof.
- A fresh file database seeds catalog rows at quantity 0, so every future date stays Unavailable. Launch raises equipment to 10 and consumables to 40 in `.verify/club.db` only. Do not copy that edit onto a remote database.
