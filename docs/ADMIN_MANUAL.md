# Administrator Manual

## Roles & permissions (RBAC)

| Role | Typical access |
|------|----------------|
| **Super Admin** | Everything, incl. user management, reports |
| **Branch Manager** | Everything operational + user creation + reports |
| **Service Advisor** | Customers, vehicles, appointments, work orders, inspections, invoices |
| **Mechanic** | Assigned work orders, inspections, vehicle lookups |
| **Cashier** | Invoices, payments, refunds |
| **Inventory Manager** | Inventory, suppliers, purchase orders |
| **Customer** | (Reserved) self-service portal account |

Permissions are enforced server-side by `RolesGuard`. A user lacking a role receives
`403 Forbidden` regardless of the UI.

**Module access for the newer features** (same guard, same roles):
- Check-In, Estimates, Warranties, Workshop Bays, Workflow board, Engagement (comms/reminders):
  Super Admin, Branch Manager, Service Advisor (Check-In also allows Mechanic).
- Inventory valuation, inter-branch **stock transfer**, supplier **payments/returns**:
  Super Admin, Branch Manager, Inventory Manager.
- Technician metrics: Super Admin, Branch Manager, Service Advisor.
- Loyalty points accrue automatically on paid invoices; outstanding balances are computed from
  unpaid, non-void invoices per customer and per supplier.

**POS & back-office access:**
- **Point of Sale, Cash Register, Promotions**: Super Admin, Branch Manager, Cashier (POS also
  allows Service Advisor). Inventory **reads** are open to Cashier/Service Advisor for product
  search; inventory **writes** (create/edit/adjust/transfer/delete) stay restricted to Super Admin,
  Branch Manager, Inventory Manager.
- **Employees & Accounting**: Super Admin, Branch Manager only.
- Sales **commissions** accrue automatically on POS checkout using each staff member's
  `commissionRate` (set on the Employees screen). Accounting **income** is auto-posted on POS sales;
  AR is derived from unpaid invoices and AP from received-PO totals minus supplier payments.

**Recall / reversibility:** deactivations are soft (isActive) and restorable; invoice void,
warranty void, and appointment cancel are all reversible. This keeps an auditable trail rather than
hard-deleting records.

## Managing users
- **Users** (Super Admin / Branch Manager): create, edit role/branch, deactivate.
- Or use `POST /auth/register` to create staff accounts.
- Deactivating a user (`isActive=false`) blocks login and invalidates sessions on next check.
- To onboard a **mechanic**: create a user with the `MECHANIC` role, then create a
  **Mechanic profile** (Mechanics module) linked to that user, add skills, and set hourly rate.

## Security operations
- **Passwords** are hashed with argon2 — never stored or logged in plaintext.
- **Sessions**: refresh tokens are hashed at rest and rotated on every refresh; password
  reset revokes all sessions.
- **Rate limiting** is enabled globally (`THROTTLE_TTL` / `THROTTLE_LIMIT`).
- **Audit logs** capture every mutating request (actor, action, entity, IP, user-agent).
  Query the `AuditLog` table for compliance reviews.
- **Forgot-password** responses never reveal whether an email exists (anti-enumeration). In
  development the reset token is returned in the response for testing; in production it is
  delivered via the notifications provider only.

## Configuration
- Branch records: seed or create additional branches to scope users, inventory, and invoices.
- Tax and discounts are applied per work order / invoice at creation time.
- Notification channels (email/SMS) log to console in development — wire a real provider in
  `backend/src/modules/notifications/notifications.service.ts`.

## Data & backups
- Schema changes flow through Prisma migrations (`prisma/migrations`).
- Back up PostgreSQL regularly (`pg_dump`). Test restores.
- `npm run db:reset` wipes and reseeds — **never run in production**.

## Monitoring & health
- Backend logs 5xx errors with stack traces via the global exception filter.
- Swagger (`/api/docs`) documents every endpoint for support and integration teams.
