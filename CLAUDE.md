# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What this is

VSMS — a vehicle service centre management system. NestJS 10 + Prisma + PostgreSQL API
(`backend/`, port 4000) and a Next.js 15 App Router UI (`frontend/`, port 3000). Currency is
LKR throughout; seed data is Sri Lankan across two branches (Colombo, Kandy).

## Commands

Database (from repo root):
```bash
cp .env.example .env
docker compose up -d postgres          # Postgres 16 on :5432
docker compose --profile app up --build  # full stack in Docker
docker compose --profile storage up -d   # optional MinIO (not wired into code yet)
```

Backend (`cd backend`, needs its own `.env` — `cp .env.example .env`):
```bash
npm run start:dev            # watch mode → http://localhost:4000/api/v1, Swagger at /api/docs
npm run prisma:migrate       # prisma migrate dev
npm run prisma:seed          # clears and repopulates demo data
npm run db:reset             # migrate reset --force
npm test                     # Jest unit tests (*.spec.ts under src/ and tests/)
npm test -- work-orders      # single test file/pattern
npm run test:cov
npm run test:e2e             # tests/*.e2e-spec.ts — needs DB running + seeded
npm run lint                 # eslint --fix
npm run build                # nest build → dist/
```

Frontend (`cd frontend`, needs `cp .env.example .env.local`):
```bash
npm run dev
npm run build                # output: 'standalone'; ESLint is skipped during builds
npm run lint                 # run this explicitly — the build won't catch lint errors
npx playwright install       # first time only
npm run test:e2e             # needs both servers running
npx playwright test tests/login.spec.ts
```

Demo logins (password `Admin@123`): `admin@`, `manager@`, `advisor@`, `mechanic@`,
`cashier@`, `inventory@` — all `@vsms.local`.

## Backend architecture

Everything is wired globally in `src/app.module.ts` and `src/main.ts`, so per-module code
stays thin. Registered as `APP_GUARD`s in order: `ThrottlerGuard` → `JwtAuthGuard` →
`RolesGuard`, plus an `AuditLogInterceptor`.

- **Auth is deny-by-default.** `JwtAuthGuard` is global; opt an endpoint out with `@Public()`
  (`common/decorators/public.decorator.ts`). `@Roles(Role.X, ...)` is normally applied at the
  *controller* level (see `work-orders.controller.ts`); no `@Roles()` means any authenticated
  user. `@CurrentUser()` yields `{ id, email, role, branchId }`.
- **Roles** (Prisma enum): `SUPER_ADMIN`, `BRANCH_MANAGER`, `SERVICE_ADVISOR`, `MECHANIC`,
  `CASHIER`, `INVENTORY_MANAGER`, `CUSTOMER`.
- **Response envelope.** `TransformInterceptor` wraps every success as `{ success: true, data }`.
  `AllExceptionsFilter` maps Prisma/HTTP errors to the matching error envelope. Never hand-roll
  the envelope in a controller.
- **Validation.** Global `ValidationPipe` with `whitelist` + `forbidNonWhitelisted` + `transform`.
  Any field not on the DTO is a 400, so DTOs in `modules/<x>/dto/<x>.dto.ts` are the API contract.
- **Pagination.** List endpoints take a DTO extending `PaginationQueryDto`
  (`page`/`limit`/`search`/`sortBy`/`sortOrder`, with a `skip` getter) and return
  `buildPaginatedResult(items, total, page, limit)` → `{ items, meta }`.
- **URL shape.** URI versioning with global prefix: `/api/v1/<controller>`.
- **Codes.** Human-facing document numbers come from `generateCode('WO')` → `WO-20260814-8F3A`.
- **Auditing** is automatic for POST/PATCH/PUT/DELETE; it derives the entity name from the
  route path and never blocks the response.

Business rules live in the services. Two patterns worth knowing before editing:

- **State machines are explicit.** `work-orders.service.ts` has a `TRANSITIONS` map that
  `changeStatus` validates against; other status-bearing modules (estimates, invoices, sales)
  follow the same shape. Add new statuses to both the Prisma enum and the transition map.
- **Deletes are soft and reversible.** `DELETE /:id` sets `isActive: false`; a paired
  `PATCH /:id/restore` flips it back (customers, vehicles, suppliers, inventory, bays,
  promotions, users, appointments). There are no `deletedAt` columns — filter on `isActive`.
  Similar reversibility exists for void/cancel flows. Keep this symmetry when adding modules.

Cross-module writes happen in a single Prisma transaction — e.g. POS checkout in
`sales.service.ts` decrements stock, logs a `StockMovement`, records a cash-drawer movement,
posts a `LedgerEntry`, and accrues a `Commission` atomically. Follow that when a new flow
touches inventory/cash/accounting.

Not every module gets its own controller file: `branches.module.ts` declares its controller
inline, `suppliers.controller.ts` serves both `suppliers/*` and `purchase-orders/*` routes.

## Database

`backend/prisma/schema.prisma` (~1270 lines, ~65 models) is the single source of truth.
Migrations are named in waves (`wave1_bays_insurance_nic` … `wave10_ledger_void_vehicle_catalog`);
keep that naming for new ones. `prisma/seed.ts` truncates and repopulates — never point it at
a database you care about. After schema edits run `npm run prisma:migrate` so the generated
client (and the `Role`/status enums imported across the backend) stays in sync.

## Frontend architecture

App Router with one route group: `src/app/(app)/<feature>/page.tsx` — all pages are client
components behind the auth guard in `(app)/layout.tsx`, which waits for the persisted Zustand
store to rehydrate before redirecting. `src/app/login/` sits outside the group.

- **API access** goes through `src/lib/api.ts`: an Axios instance that injects the bearer token
  from `useAuthStore`, and on a 401 performs a single de-duplicated refresh against
  `/auth/refresh` and replays the request. `apiGet/apiPost/apiPatch/apiDelete` unwrap the
  `{ success, data }` envelope — use these, not raw `api.get`.
- **Server state** is TanStack Query. `src/app/providers.tsx` installs a global `MutationCache`
  that toasts on every mutation: success text comes from `meta.successMessage`, errors from
  `apiErrorMessage`. Pass `meta: { successMessage: null }` to opt a mutation out. Query errors
  toast too (401s excluded). So mutations generally need no local toast handling.
- **CRUD pages** compose two pieces: `useCrud(endpoint, queryKey, label)` for
  create/update/remove/restore mutations with list invalidation, and `<ResourceList>` for the
  searchable, paginated table (it owns its own `useQuery` with `[queryKey, search, page, params]`).
  Prefer extending these over writing a bespoke table.
- **Auth state** is Zustand persisted to `localStorage` under `vsms-auth`.
- **Offline POS.** `src/lib/offline.ts` queues checkouts in `localStorage` (`vsms-offline-sales`)
  and flushes them to `/sales/checkout` on reconnect; the queue is append-only by design, so
  there is no conflict resolution. The service worker (`public/sw.js`) only registers in
  production builds.
- Path alias `@/*` → `./src/*`. UI kit lives in `src/components/ui/`; shared types in
  `src/types/index.ts`.

## Docs

`docs/` holds ARCHITECTURE.md, ERD.md, API.md, DEPLOYMENT.md, USER_MANUAL.md, ADMIN_MANUAL.md,
AUDIT_REPORT.md. ARCHITECTURE.md and ERD.md are the ones worth reading before a structural
change; the manuals describe user-facing behaviour and should be updated when flows change.
