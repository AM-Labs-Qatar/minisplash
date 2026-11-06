# Mini Splash · Party Club preview

Open `index.html` in Chrome. Start a party from any package card or the main navigation, then go through Date → Items → Add-ons → Details → Checkout. Enter sample customer details and use the on-screen sample card to simulate a Sadad success or decline. The portal sends no payment requests, collects no card details, and never charges money.

Open Staff dashboard → Availability to select a day and manage packages, individual inventory items, and full-day closures. An item block applies wherever the same equipment is offered. Successful demo requests reserve their selected inventory for the day, while unrelated items remain available. Staff can cancel a booking to release its reservations. Bookings created with the older demo keep their whole-day hold because they did not record item allocations.

The updated Summer 2026 brochure is the source for the catalog and product photos. Infinity Slide uses the QAR 350 listing from the later add-on table. The earlier table shows it at QAR 450 beside a duplicate Castle Bounce label. The blank add-on entries were omitted.

The preview uses one browser's local storage. It assumes one reservable set per item per day. Quantity-based add-ons such as chairs are quoted per unit, but the same item category is reserved as a whole for that date. Browser file storage behavior can vary. To serve the directory from your computer, run `python3 -m http.server 8765 --bind 127.0.0.1` and open http://127.0.0.1:8765.

Run `python3 build.py` to regenerate the self-contained `index.html`. Catalog entries are in `catalog.js`, booking and stock logic are in `booking.js`, and customer and staff routes are in `app.js`.

Before a live launch, put availability and quotes in a shared database, enforce reservations atomically on the server, require staff sign-in, and connect the payment flow to Sadad after merchant activation. Validate the booking reference and amount with the gateway server-side before recording a real payment.

## Vercel preview projects

This source includes two independent Vercel project roots, `vercel/customer` and `vercel/staff`. Import the same private GitHub repository into two Vercel projects, using those root directories and the included project settings. Both roots already contain the generated deployable files. Regenerate them from the source with `python3 build-vercel.py` after editing.

Set `STAFF_USERNAME` and `STAFF_PASSWORD` on the staff project in Vercel for the deployment environment you intend to use. The staff application is served only after a server-side sign-in. Use a unique password and keep both values out of GitHub. Connect a dedicated private Vercel Blob store to the staff project and enable BLOB_READ_WRITE_TOKEN for production. The staff API stores bookings and calendar changes, and the customer site reads public availability from it. Use Save availability to publish staged calendar changes. The standalone HTML still uses browser storage. Requests from the old browser-only version must be submitted again.
