# User Manual

This guide covers day-to-day use for workshop staff.

## Signing in
1. Open the app (http://localhost:3000).
2. Enter your email and password → **Sign in**.
3. Use the moon/sun icon (top-right) to switch light/dark mode. Use the logout icon to sign out.

Your role controls which actions you can perform (see the Admin Manual).

## Dashboard
The landing page shows headline KPIs — monthly & daily revenue, open work orders, vehicles
serviced, new customers, low-stock items — plus a revenue trend and work-order status chart.

## Customers
- **Customers → search** by name, phone, or email.
- Open a customer to view profile, vehicles, notes, and history.
- Add a **note** to record calls or preferences.

## Vehicles
- Register a vehicle against a customer with registration number, VIN, make/model, fuel,
  transmission, and mileage.
- Open a vehicle to see its full **service history**.

## Appointments
- Create an appointment for a customer + vehicle at a date/time.
- **Reschedule**, **assign a mechanic**, or **cancel** as needed.
- Filter by status or date range.

## Work Orders (Job Cards)
1. Create a work order from an appointment or directly for a vehicle.
2. Record the **complaint** and **diagnosis**.
3. Add **labor**, **part**, and **service** lines. Adding a part automatically reduces stock.
4. Maintain the **service checklist**.
5. Move the status through the workflow:
   `OPEN → IN_PROGRESS → WAITING_PARTS → QUALITY_CHECK → COMPLETED → DELIVERED`.
   Invalid jumps are blocked. Completion notifies the team.

## Inspections
- Create a digital inspection for a vehicle, add checklist items and photos (with damage
  markers), then **submit** for approval. A manager/advisor **approves** or **rejects**.

## Inventory
- Track spare parts, stock levels, and cost/sell prices.
- **Low-stock** items are flagged. Use **Adjust** to correct stock (records a movement).

### Bulk import from Excel
Adding parts one at a time is slow for a first stock-take or a new price list. Use
**Import Excel** on the Inventory page instead:

1. Click **Template** to download `vsms-inventory-template.xlsx`. It has every column, an
   **Instructions** sheet explaining each one, and three grey `EXAMPLE-*` sample rows.
2. Fill in the **Items** sheet — one part per row. The sample rows are ignored on import, so
   you can overwrite them or leave them in place. Only **SKU** and **Name** are required.
3. Pick the file, optionally choose a **branch** to assign every item to, and click
   **Validate**. Nothing is saved yet — you get a preview of what would be created or updated.
4. If any row has a problem it is listed with its row number and column, and **nothing is
   saved**. Fix those rows in the spreadsheet and upload again.
5. When the preview looks right, click **Import**. Items appear in the list immediately.

Notes:
- An import is **all-or-nothing** — a file either applies in full or not at all.
- To correct items you have already loaded, tick **Update items that already exist** and
  re-upload. Rows are matched on **SKU**.
- On an update, **Quantity** is read as the newly counted figure and the difference is posted
  as a stock adjustment. Leave the cell blank to keep the current stock untouched.
- Every stock movement from one upload shares a batch reference (`IMP-…`) shown on completion.
- Up to 2000 rows and 5MB per upload.

## Suppliers & Purchasing
- Manage suppliers and raise **purchase orders**.
- Mark a PO **sent**, then **receive** it — this creates a GRN and increases stock.

## Invoices & Payments
1. Generate an **invoice** from a work order (tax and discount applied automatically).
2. **Download the PDF** to print or email.
3. Record a **payment** (cash, card, bank transfer, cheque, wallet). Partial payments are
   supported; the invoice becomes `PAID` when fully settled.
4. Process **refunds** if required.

## Vehicle Check-In
- **Check-In → New Check-In**: pick a vehicle, record **odometer** and **fuel level**, tick the
  **accessories checklist** (spare wheel, jack, tool kit, audio, dash camera, floor mats), note
  **existing damages**, then capture the customer's **digital signature** to acknowledge the
  vehicle condition on drop-off.

## Service Workflow board
- **Workflow Board** shows all active jobs as a live kanban — Waiting, In Service, Waiting for
  Parts, Quality Check, Ready for Collection — with the vehicle, mechanic and bay on each card.
  It auto-refreshes every 15 seconds.

## Workshop bays
- **Workshop Bays**: create bays (General Service, Engine Repair, Wheel Alignment, Electrical),
  see which are **Occupied** vs **Available**, and assign a bay when opening a work order.

## Technicians
- **Technicians** lists staff mechanics with their skills and availability. Click **Metrics** to
  see completed jobs, labour hours and revenue generated.

## Estimates & Quotations
1. **Estimates → New Estimate**: choose customer + vehicle, add labour/part/service line items,
   set tax and discount — the total is calculated live.
2. Move it through **Send → Approve/Reject**. An **Approved** estimate can be **Converted** to a
   work order (job card) in one click.

## Service packages
- **Packages**: bundle several services into a fixed-price package (e.g. Complete Care Package).

## Warranty
- **Warranties**: register a service or spare-part warranty with an expiry date. Warranties past
  their expiry are flagged automatically; you can **Claim** or **Void** an active warranty.

## Customer engagement
- **Engagement → Reminders**: schedule follow-ups (e.g. next-service call) and mark them Done.
- **Engagement → Communication Logs**: record every call, SMS, email or WhatsApp with a customer.
- Customer **loyalty points** accrue automatically when invoices are paid, and each customer
  profile shows their **outstanding balance**.

## Inter-branch transfers & supplier returns
- On **Inventory**, use **Transfer** to move a stock item to another branch.
- On **Suppliers**, use **Pay** to record a supplier payment and **Return** to send defective
  stock back (which reduces on-hand quantity).

## Point of Sale (POS)
1. **Point of Sale**: type in the search box to find products, click a tile to add it to the cart.
2. Adjust quantities with the +/− buttons, apply a **coupon code** (Apply), set a manual discount
   and tax, choose the **payment method** and enter the amount paid — the change is calculated.
3. **Checkout** completes the sale: stock is reduced, a cash movement is recorded (if the drawer is
   open), income is posted to accounting, and the **receipt PDF** downloads automatically.
4. **Hold** suspends a sale; resume it later from the *Held Sales* list. **Clear** empties the cart.
- **Offline:** if the device loses connection, a checkout is **queued locally** and syncs
  automatically when back online — watch the Online/Offline indicator in the top bar.

## Promotions & discounts
- **Promotions**: create coupon codes (percentage or fixed), with minimum spend, validity dates and
  usage limits. Use the built-in **tester** to preview a coupon's discount. Coupons apply at POS or
  on estimates/invoices via the discount field.

## Cash register
- **Cash Register**: **Open Drawer** with a starting float, record **Cash In / Out / Sale / Refund**
  movements (running balance updates), then **Close Drawer** — enter the counted cash to see the
  **variance** (over/short). Past shifts appear in the history.

## Employees
- **Employees**: click **Manage** on a staff member to mark **attendance**, schedule **shifts**, and
  set a **sales commission rate**. Commissions accrue automatically on POS sales; the summary shows
  present days and total commission earned.

## Accounting
- **Accounting**: view **Total Income / Expense / Net Profit** and **Accounts Receivable / Payable**.
  **Add Entry** to record income or expenses; POS sales post income automatically.

## Barcode & QR labels
- On **Inventory**, use the **Label** action to view a printable **barcode + QR** for the item and
  print it for shelf/parts labelling.

## Recall / undo an action
- Deactivated records (customers, vehicles, services, suppliers, inventory, bays, promotions) show a
  green **Restore** button. Voided invoices can be **Un-void**ed, voided warranties **Reactivated**,
  and cancelled appointments **Recalled** back to scheduled.

## Reports
- Go to **Reports** and export Revenue, Service, Inventory, **Dead-Stock**, Customer, Mechanic, or
  Appointment reports as **PDF, Excel, or CSV**. Inventory also has a **valuation** endpoint
  (cost vs. retail value).

## Settings
**Management → Settings** holds everything that shapes printed documents and system defaults.
Viewing is open to any signed-in user; only a **Super Admin** or **Branch Manager** can save.
Each tab has its own **Reset to defaults**.

**Company** — trading and legal name, VAT/TIN, business registration number, logo (PNG or JPEG
under 500KB, embedded into every PDF), address and contact details. These print at the top of
invoices and receipts. A branch that has its own address and phone overrides this on that
branch's documents, so head-office details act as the fallback.

**Invoice** — the **accent colour** that fills the invoice masthead and total bar (with a live
preview), the default tax rate and payment terms for new invoices, switches for the optional
**vehicle panel**, **payment summary** and **bank details** blocks, and the wording: who cheques
are payable to, the closing message, and the numbered **notes & terms** (one per line).

**Printing** — separate profiles for invoices and receipts.
- *Invoice*: paper size (A4 / Letter / Legal), orientation, page margin, and copies.
- *Receipt*: thermal roll width (58 or 80 mm), copies, an extra header and footer line, and
  whether to print the phone number.
- **Copies** genuinely repeats the document, so one print job produces that many sets or slips.
- **Auto-print** sends the PDF straight to the browser's print dialog instead of saving it —
  for receipts this fires right after checkout.
- **Printer name** is a label only. A web page cannot choose a printer for you, so this records
  which device staff should pick in the print dialog.

**Preferences** — date format, currency symbol, rows per page, and the default reorder level for
new inventory items.

**Security** — change your own password (current password required, minimum 8 characters, with a
strength indicator) and see the account you are signed in as. Other staff accounts and their
roles are managed under **Management → Employees**.

## Printed invoice layout
The invoice PDF follows the standard workshop form:
- Masthead with your logo, business name, address, contact details and VAT number.
- A strip carrying the invoice number, date, due date and status.
- **Bill to** and **Vehicle** panels side by side.
- **Services performed** and **Parts supplied** as separate tables, each with its own subtotal.
  A line is placed by its kind — parts print with their part number, labour and services print
  in the services table.
- Totals bottom-right: subtotal, discount (only when one applies), tax, **TOTAL**, then amount
  paid and balance due.
- Notes and terms, bank details, the payable-to line and your closing message.

Sections with no content are dropped — an invoice with no parts prints no parts table, and one
raised without a job card prints no vehicle panel.
