# Architecture

VSMS follows **Clean Architecture** on both the backend and the frontend, keeping
business rules independent of frameworks, UI, and databases.

## Backend (NestJS)

```
Presentation   →  Controllers (HTTP, Swagger, validation entry)
Application    →  Services / Use-cases, DTOs, Validators
Domain         →  Prisma entities, business rules (e.g. work-order status machine)
Infrastructure →  PrismaService, repositories, file storage, JWT/Passport, notifications
```

### Cross-cutting concerns
- **AuthN** — Passport JWT strategy; access + refresh tokens; refresh rotation with hashed
  token persistence (`RefreshToken`).
- **AuthZ** — `JwtAuthGuard` (global) + `RolesGuard` (global) with `@Roles()` metadata and a
  `@Public()` escape hatch.
- **Validation** — global `ValidationPipe` (whitelist + transform) with `class-validator` DTOs.
- **Errors** — global `AllExceptionsFilter` maps Prisma + HTTP errors to a consistent envelope.
- **Responses** — global `TransformInterceptor` wraps success payloads in `{ success, data }`.
- **Auditing** — `AuditLogInterceptor` records mutating requests (POST/PATCH/PUT/DELETE).
- **Security** — Helmet, CORS allow-list, throttling (`@nestjs/throttler`), argon2 password
  hashing, parameterized queries via Prisma (SQL-injection safe).
- **API** — URI versioning (`/api/v1`), pagination/filter/sort/search, OpenAPI docs at `/api/docs`.

### Request lifecycle
```
Request → Helmet/CORS → ThrottlerGuard → JwtAuthGuard → RolesGuard
        → ValidationPipe → Controller → Service → Prisma → PostgreSQL
        → TransformInterceptor → AuditLogInterceptor → Response
        (errors → AllExceptionsFilter)
```

## Frontend (Next.js App Router)

```
App layer     →  routing, layouts, middleware, providers (Query + theme)
Feature layer →  route groups & pages (dashboard, customers, work-orders, …)
Shared layer  →  UI kit, hooks, services (Axios client), store (Zustand), types, utils
```

- **State** — server state via TanStack Query; auth/session via Zustand (persisted).
- **API client** — Axios instance with request-token injection and automatic refresh-on-401.
- **Auth guard** — client-side guard in the `(app)` layout redirects unauthenticated users.
- **Theming** — `next-themes` class strategy; clean blue palette via CSS variables (light/dark),
  Times New Roman typography, and a live system clock in the top bar.
- **Accessibility** — semantic landmarks, labelled inputs, `aria-current`, focus rings.
- **Auth guard** waits for the persisted store to rehydrate before redirecting, so deep links
  and refreshes keep valid sessions.

The backend spans **31 feature modules**; the frontend exposes **29 pages** covering every module —
front office, workshop, catalog & stock, **POS/sales, cash register, promotions, employees,
accounting, barcode/QR labels**, and reporting. Currency is LKR throughout.

### POS & offline
- **POS checkout** runs as one atomic transaction: validate + decrement stock, record a cash-drawer
  movement, post accounting income, and accrue the cashier's commission.
- The app is a **PWA** (web manifest + service worker for app-shell caching). POS checkouts made
  while offline are appended to a **localStorage queue** and flushed to `/sales/checkout` on
  reconnect. Because POS sales are append-only, conflict handling is intentionally minimal.
- Barcodes (Code128 via bwip-js) and QR codes (qrcode) are generated server-side and returned as
  PNG data URLs for printable labels.

## Data flow example — "Complete a service and bill it"
1. Service Advisor opens a **Work Order** (job card) for a customer's vehicle.
2. Mechanic adds **labor** and **parts** lines — parts decrement **Inventory** and log a
   `StockMovement`.
3. Work order transitions `OPEN → IN_PROGRESS → QUALITY_CHECK → COMPLETED` (validated
   state machine) → emits a **notification**.
4. Cashier generates an **Invoice** from the work order (tax + discount computed), downloads
   the **PDF**, and records a **Payment** → invoice becomes `PAID`.
5. **Dashboard** KPIs and **Reports** reflect the new revenue immediately.
