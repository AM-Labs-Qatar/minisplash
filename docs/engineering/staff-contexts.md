# Staff contexts

The staff CMS is one document with several owners. Keep writes on the matching surface:

| Context | Owns | Staff surface |
| --- | --- | --- |
| Inventory | SKUs, on-hand counts, movements, quarantine | `/staff/inventory` |
| Catalog | Packages, custom prices, stock recipes (BOM) | `/staff/packages` |
| Availability | Day/package/item blocks, setup/turnaround buffers | `/staff/availability` |
| Fulfillment | Schedule, reserve, pack, deliver, return, complete | `/staff/bookings/[id]` |
| Billing | Invoices, ledger entries, payment gateway | `/staff/bookings/[id]` (writes), `/staff/invoices` (read), `/api/payments/webhook` |

`sellableItems()` is the Availability catalog name list. Warehouse free quantity is `availableStock`. Do not mix those names.

Customer booking availability uses a non-PII `warehouse` snapshot (`toPublicWarehouse`) so calendar and checkout refuse dates/items when free stock cannot cover demand. Staff day/item blocks still apply. Exclusive `booking.items` day locks apply only when that warehouse snapshot is absent (legacy tests).

Payment automation (Billing): checkout issues the invoice, opens a gateway session (`lib/payments`), and posts `Card online` only via webhook reconcile (or the demo adapter’s complete path). Staff cash/transfer/terminal entries stay manual. Card online refunds call the gateway first, then the ledger. Fulfillment never writes money.
