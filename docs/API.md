# API Guide

- **Base URL:** `http://localhost:4000/api/v1`
- **Interactive docs (Swagger):** `http://localhost:4000/api/docs`
- **Auth:** `Authorization: Bearer <accessToken>` on all routes except those marked public.
- **Response envelope:** `{ "success": true, "data": ... }`; errors: `{ "success": false, "statusCode", "error", "message", "path", "timestamp" }`.
- **Pagination:** list endpoints accept `page`, `limit`, `search`, `sortBy`, `sortOrder` and
  return `{ items, meta }`.

## Auth
| Method | Path | Access | Description |
|--------|------|--------|-------------|
| POST | `/auth/login` | public | Login → access + refresh tokens |
| POST | `/auth/refresh` | public | Rotate refresh token |
| POST | `/auth/register` | admin | Create staff account |
| POST | `/auth/logout` | auth | Revoke refresh token(s) |
| POST | `/auth/forgot-password` | public | Request reset token |
| POST | `/auth/reset-password` | public | Reset via token |
| POST | `/auth/change-password` | auth | Change own password |
| GET  | `/auth/me` | auth | Current user |

## Resources (CRUD + actions)
| Resource | Base path | Notable actions |
|----------|-----------|-----------------|
| Users | `/users` | deactivate |
| Customers | `/customers` | `/:id/history`, `/:id/notes`, outstanding balance & loyalty on profile |
| Engagement | `/customers` | `/:id/communications`, `/engagement/communications`, `/:id/reminders`, `/engagement/reminders`, `/reminders/:id/status` |
| Vehicles | `/vehicles` | `/:id/service-history` (insurance + documents fields) |
| Check-Ins | `/check-ins` | fuel, accessories, damages, digital signature |
| Appointments | `/appointments` | `/:id/reschedule`, `/:id/assign`, cancel, `/:id/restore` (recall) |
| Work Orders | `/work-orders` | `/board`, `/:id/status`, `/:id/items`, `/:id/checklist`, bay allocation |
| Workshop Bays | `/bays` | `/occupancy` (live board) |
| Inspections | `/inspections` | `/:id/photos`, `/:id/submit`, `/:id/approve`, `/:id/reject` |
| Estimates | `/estimates` | `/:id/send`, `/:id/approve`, `/:id/reject`, `/:id/convert` |
| Services | `/services` | `/packages` (list & create) |
| Mechanics | `/mechanics` | `/:id/skills`, `/:id/attendance`, `/:id/productivity` (metrics) |
| Inventory | `/inventory` | `/low-stock`, `/valuation`, `/transfers`, `/:id/adjust`, `/:id/transfer`, `/import/template` (XLSX), `/import` (bulk upload) |
| Suppliers | `/suppliers`, `/purchase-orders` | `/:id/send`, `/:id/receive` (GRN), `/:id/payments`, `/:id/returns`, `/purchase-returns` |
| Warranties | `/warranties` | `/:id/claim`, `/:id/void`, `/:id/reactivate` (auto-expiry) |
| POS Sales | `/sales` | `/checkout`, `/hold`, `/held`, `/:id/receipt` (PDF), delete held |
| Promotions | `/promotions` | `/validate`, `/:code/redeem`, CRUD + `/:id/restore` |
| Cash Register | `/cash-register` | `/open`, `/movements`, `/close`, `/current`, `/history` |
| Employees | `/employees` | `/:id/summary`, `/:id/attendance`, `/:id/shifts`, `/:id/commission-rate` |
| Accounting | `/accounting` | `/summary` (P&L, AR/AP), `/ledger` (CRUD) |
| Labels | `/labels` | `/barcode` (Code128), `/qr` — return PNG data URLs |
| Invoices | `/invoices` | `/:id/pdf` (branded A4), `/:id/void`, `/:id/unvoid` (LKR) |
| Payments | `/payments` | `/:id/refund` (cash/card/bank/mobile) |
| Settings | `/settings` | `/company`, `/invoice`, `/printing`, `/preferences` — GET all or one group, PATCH to update, DELETE `/:group` to reset |
| Branches | `/branches` | list active branches |
| Notifications | `/notifications` | `/unread-count`, `/:id/read` |
| Dashboard | `/dashboard` | `/kpis`, `/revenue-trend`, `/work-order-status`, `/top-mechanics` |
| Reports | `/reports/:type` | types: revenue, services, inventory, dead-stock, customers, mechanics, appointments · `?format=json\|csv\|excel\|pdf` |

## Example
```bash
# Login
curl -X POST http://localhost:4000/api/v1/auth/login \
  -H 'Content-Type: application/json' \
  -d '{"email":"admin@vsms.local","password":"Admin@123"}'

# Use the token
curl http://localhost:4000/api/v1/dashboard/kpis \
  -H "Authorization: Bearer <accessToken>"
```

## Recall / undo
Soft-deletable resources (Customers, Vehicles, Services, Suppliers, Inventory, Bays, Promotions)
expose `PATCH /:id/restore` to reactivate. Status reversals: invoices `/:id/unvoid`, warranties
`/:id/reactivate`, appointments `/:id/restore`.

Regenerate the OpenAPI JSON at `http://localhost:4000/api/docs-json`.
