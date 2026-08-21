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
npm test                     # Jest unit tests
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

**Test file naming matters.** `npm test` uses `testRegex: .*\.spec\.ts$` over both `src/` and
`tests/`. E2E specs stay out of that run only because they are named `*.e2e-spec.ts` — a dash,
not a dot, before `spec`. Name a new E2E file `foo.e2e-spec.ts`, never `foo.e2e.spec.ts`, or the
unit run will pick it up and fail without a database.

**The test surface is thin.** Unit specs exist only for `auth`, `cash-register`, `inventory`,
`sales`, `work-orders` and `common/utils/code-generator`; E2E is one backend spec
(`tests/auth.e2e-spec.ts`) and one Playwright spec (`frontend/tests/login.spec.ts`). A green
`npm test` says almost nothing about the other 23 modules — exercise changed flows by hand or
add a spec.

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
- **`SUPER_ADMIN` gets no implicit bypass.** `RolesGuard` is a plain `requiredRoles.includes(user.role)`
  check, so a super admin is 403'd by any `@Roles()` list that omits it. Every existing
  `@Roles()` therefore names `Role.SUPER_ADMIN` explicitly — keep doing that on new controllers.
- **Branch scoping is opt-in, not enforced.** `inventory`, `work-orders`, `invoices` and
  `appointments` accept an optional `?branchId=` on their list DTOs and filter on it; the other
  list endpoints return every branch. Nothing derives the branch from the token, so a caller
  can still address another branch's data by passing its id — treat branch isolation as a
  convention, not a guarantee, when adding branch-aware endpoints. The exception is the cash
  register (below), which *is* scoped from `@CurrentUser().branchId`.
- **Cash drawers are per branch.** `cash-register.service.ts` scopes every session lookup with
  `{ status: 'OPEN', branchId }`, taking the branch from the caller's token, so each branch runs
  its own shift concurrently. POS checkout and sale voids post their cash movements into the
  drawer of the acting user's branch. Never reintroduce an unscoped
  `findFirst({ where: { status: 'OPEN' } })` — one branch's open drawer would then block or
  absorb every other branch's trade.
- **Response envelope.** `TransformInterceptor` wraps every success as `{ success: true, data }`.
  `AllExceptionsFilter` maps Prisma/HTTP errors to the matching error envelope. Never hand-roll
  the envelope in a controller.
- **Validation.** Global `ValidationPipe` with `whitelist` + `forbidNonWhitelisted` + `transform`.
  Any field not on the DTO is a 400, so the DTOs are the API contract. Note the file name is
  singular: `modules/customers/dto/customer.dto.ts`, `modules/work-orders/dto/work-order.dto.ts`.
- **Pagination.** List endpoints take a DTO extending `PaginationQueryDto`
  (`page`/`limit`/`search`/`sortBy`/`sortOrder`, with a `skip` getter) and return
  `buildPaginatedResult(items, total, page, limit)` → `{ items, meta }`.
- **URL shape.** URI versioning with global prefix: `/api/v1/<controller>`.
- **Codes.** Human-facing document numbers come from `generateCode('WO')` → `WO-20260814-8F3A`.
- **PDFs** are built with pdfmake via `renderPdf(docDefinition)` in `common/utils/pdf.ts` —
  used by invoices, sales receipts, and reports.
- **Notifications are in-app only.** `notifications.service.emit()` writes a DB row that the UI
  polls; there is no email or SMS transport wired up.
- **Auditing** is automatic for POST/PATCH/PUT/DELETE; it derives the entity name from the
  route path and never blocks the response.

Business rules live in the services. Three patterns worth knowing before editing:

- **Work orders are the only declarative state machine.** `work-orders.service.ts` has a
  `TRANSITIONS` map that `changeStatus` validates against. Nothing else has one: estimates,
  invoices, and sales enforce their status rules with ad-hoc `BadRequestException` guards
  inline in each method (e.g. "Converted estimates cannot change status", "Only voided invoices
  can be un-voided"). Don't go looking for a transition map in those modules. Invoice status is
  *derived* rather than set — `recalculate` compares paid total against invoice total to land on
  `PAID` / `PARTIALLY_PAID` / `ISSUED`. If you add a status to a Prisma enum, update the
  work-order map or the relevant inline guards accordingly.
- **Completed POS sales are voided, not deleted.** `DELETE /sales/:id` only removes held or
  draft sales. `POST /sales/:id/void` (SUPER_ADMIN / BRANCH_MANAGER) is the reversal path: it
  restocks each line with a compensating `RETURN` StockMovement, posts a `REFUND` cash movement,
  writes an offsetting `EXPENSE` ledger entry rather than deleting the income, deletes the
  accrued commission, and leaves the sale as `CANCELLED` so the receipt code stays resolvable.
  Any new flow that writes across those tables needs the same five-way reversal.
- **Excel bulk import is validate-then-commit and all-or-nothing.**
  `GET /inventory/import/template` emits the workbook; `POST /inventory/import` (multipart,
  `FileInterceptor`) reads it back. The `COLUMNS` array in `inventory-import.service.ts` is the
  single source of truth for the sheet — it drives the generated header, the Instructions sheet
  and the parser, so adding a column means editing that one array. Callers send `dryRun=true`
  to preview; every bad row is collected and returned together rather than throwing on the
  first, and if *any* row fails nothing is written. Rows whose SKU starts with `EXAMPLE-` are
  the template's own samples and are reported as skipped. Creates go through `createMany` with
  movements matched back by SKU; an update treats a filled Quantity cell as a recount and posts
  only the delta as an `ADJUSTMENT`, all stamped with one `generateCode('IMP')` batch reference.
- **Settings are one JSON blob per group, always merged over defaults.** `settings.service.ts`
  holds a `DEFAULTS` object covering every field; reads merge the stored `Setting` row over it,
  so a fresh install with no rows still returns a complete object and callers never null-check.
  Writes merge too — one level deep into nested objects (`printing.invoice`, `invoice.bankDetails`)
  — so a PATCH of one tab cannot blank the fields it omitted. Arrays replace wholesale, because
  `footerNotes` is ordered. `DELETE /settings/:group` drops the row to fall back to defaults.
  Anything printed should read settings rather than hardcoding: the invoice and receipt builders
  take `AllSettingsDto` and derive colours, wording, paper size and currency from it.
- **Printing is server-side page setup, not printer control.** A browser cannot choose a printer
  or force a copy count. So `paperSize`/`orientation`/`marginMm` shape the generated PDF,
  `copies` is honoured by *repeating the document* inside the same PDF, and `printerName` is
  only a label for staff. `autoPrint` is a frontend concern — `src/lib/print.ts` renders the
  blob in a hidden iframe and calls `print()`. Don't add settings implying more control than this.
- **Invoice lines carry their own kind.** `InvoiceItem.kind` (`WorkOrderItemType`, reused rather
  than duplicated) and `partNumber` decide whether a line prints in the services or the parts
  table. They are copied from the work order at invoice creation — deliberately denormalised, so
  editing the stock item later cannot rewrite a historical invoice.
- **Deletes are soft and reversible.** `DELETE /:id` sets `isActive: false`; a paired
  `PATCH /:id/restore` flips it back (customers, vehicles, suppliers, inventory, bays,
  promotions, users, appointments). There are no `deletedAt` columns — filter on `isActive`.
  Similar reversibility exists for void/cancel flows. Keep this symmetry when adding modules.
- **Cross-module writes happen in a single Prisma transaction** — e.g. POS checkout in
  `sales.service.ts` decrements stock, logs a `StockMovement`, records a cash-drawer movement,
  posts a `LedgerEntry`, and accrues a `Commission` atomically. Follow that when a new flow
  touches inventory/cash/accounting.

Module layout is not uniform. Most of the 29 modules under `src/modules/` are the usual
module/controller/service/dto set, but `branches`, `labels`, and `vehicle-catalog` are
single-file — controller and logic live inside `<name>.module.ts` with no service. And
`suppliers.controller.ts` declares a bare `@Controller()` so it can serve both `suppliers/*`
and `purchase-orders/*` routes from one class. Three modules carry a second
file beside the service: `inventory/inventory-import.service.ts` (Excel template and bulk
import), `invoices/invoice-pdf.ts` and `sales/receipt-pdf.ts` (document builders, kept out of
the services so the business logic stays readable).

## Database

`backend/prisma/schema.prisma` (~1310 lines, 56 models, 25 enums) is the single source of truth.
Migrations are named in waves (`wave1_bays_insurance_nic` … `wave13_settings_invoice_line_kind`);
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
- **Server state** is TanStack Query (`staleTime` 30s, one retry, no refetch on focus).
  `src/app/providers.tsx` installs a global `MutationCache` that toasts on every mutation:
  success text comes from `meta.successMessage`, errors from `apiErrorMessage`. Pass
  `meta: { successMessage: null }` to opt a mutation out. Query errors toast too (401s
  excluded). So mutations generally need no local toast handling.
- **CRUD pages** compose two pieces: `useCrud(endpoint, queryKey, label)` from
  `src/hooks/use-crud.ts` (create/update/remove/restore mutations that invalidate `[queryKey]`,
  and which also exports `apiErrorMessage`), and `<ResourceList>` from
  `src/components/resource-list.tsx` for the searchable, paginated table — it owns its own
  `useQuery` keyed `[queryKey, search, page, paramKey]` and hardcodes `limit: 10`. Prefer
  extending these over writing a bespoke table.
- **Auth state** is Zustand persisted to `localStorage` under `vsms-auth`.
- **Offline POS.** `src/lib/offline.ts` queues checkouts in `localStorage` (`vsms-offline-sales`)
  and flushes them to `/sales/checkout` on reconnect; the queue is append-only by design, so
  there is no conflict resolution. The service worker (`public/sw.js`) only registers in
  production builds.
- **Page names don't match API resource names.** Several routes are renamed for users, so
  grepping the backend for a page's name finds nothing: `technicians/` → `/mechanics`
  (plus `/employees`), `pos/` and `sales-history/` → `/sales`, `packages/` → `/services/packages`,
  `engagement/` → `/customers/engagement/*`, `workflow/` → `/work-orders/board`. (`settings/` is the exception that matches: `/settings`.) Start from the
  page's `apiGet`/`useCrud` endpoint string, not the folder name.
- Path alias `@/*` → `./src/*`. UI kit lives in `src/components/ui/`; shared types in
  `src/types/index.ts`.

## Docs

`docs/` holds ARCHITECTURE.md, ERD.md, API.md, DEPLOYMENT.md, USER_MANUAL.md, ADMIN_MANUAL.md,
AUDIT_REPORT.md. ARCHITECTURE.md and ERD.md are the ones worth reading before a structural
change; the manuals describe user-facing behaviour and should be updated when flows change.
