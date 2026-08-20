# Vehicle Service Management System (VSMS)

An enterprise-grade, production-shaped system for vehicle service centers, auto repair
workshops, garages, fleet maintenance companies, and inspection centers.

Built entirely with **free, open-source tooling** — designed and verified on macOS (Apple Silicon).

---

## Tech Stack

| Layer     | Technology |
|-----------|-----------|
| Frontend  | Next.js 15 (App Router), React 19, TypeScript, Tailwind CSS, TanStack Query, Zustand, Axios |
| Backend   | NestJS 10, TypeScript, Prisma ORM, PostgreSQL, JWT auth, RBAC |
| Reporting | pdfmake (PDF), ExcelJS (XLSX), native CSV |
| Barcode/QR | bwip-js (Code128), qrcode |
| Offline   | PWA (web manifest + service worker), localStorage sync queue |
| Docs      | Swagger / OpenAPI |
| Testing   | Jest, Supertest, Playwright |
| DevOps    | Docker, Docker Compose |

---

## Architecture

Clean Architecture with clear separation of concerns.

```
VSMS/
├── backend/            # NestJS API (Presentation → Application → Domain → Infrastructure)
│   ├── src/
│   │   ├── modules/    # 31 feature modules (auth, customers, vehicles, check-ins,
│   │   │               #   work-orders, bays, estimates, warranties, sales/POS,
│   │   │               #   cash-register, promotions, employees, accounting, labels, …)
│   │   ├── common/     # guards, decorators, filters, interceptors, DTOs, utils
│   │   ├── config/     # typed configuration
│   │   └── prisma/     # PrismaService (infrastructure)
│   └── prisma/         # schema.prisma + seed
├── frontend/           # Next.js app (app / features / shared layers)
│   └── src/
│       ├── app/        # routing, layouts, pages
│       ├── components/ # UI kit + layout + charts
│       ├── lib/        # api client, utils
│       ├── store/      # Zustand auth store
│       └── types/
├── docs/               # ERD, API, deployment, user/admin manuals, audit report
└── docker-compose.yml  # Postgres + MinIO (optional) + app services
```

See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) and [docs/ERD.md](docs/ERD.md).

---

## Feature Modules (31 backend modules · 29 frontend pages)

**Front office** — Auth · Users · Customers (NIC, loyalty points, outstanding balance) ·
Customer Engagement (communication logs & reminders) · Vehicles (insurance, documents) ·
Appointments (bay & technician allocation) · **Vehicle Check-In** (fuel, accessories,
existing damages, **digital signature**).

**Workshop** — Work Orders / Job Cards · **Workshop Bays** (occupancy) ·
**Service Workflow board** (live kanban) · Inspections · Technicians (skills, attendance,
**performance metrics**).

**Catalog & stock** — Services · **Service Packages** · Inventory (part/OEM/brand,
valuation, low-stock, **inter-branch transfer**, **barcode/QR labels**) · Suppliers
(payments, outstanding, **purchase returns**) · Purchase Orders & GRN.

**Sales & after-sales** — **Point of Sale** (cart, coupon, hold/resume, receipt) ·
**Estimates/Quotations** (approve → convert to job card) · Invoices (PDF) ·
Payments (cash/card/bank/mobile, split, refunds) · **Promotions & Discounts** (coupons) ·
**Warranty Management** (auto-expiry, claims) · **Cash Register** (drawer, shifts, reconciliation).

**Back office** — **Employees** (attendance, shifts, **sales commissions**) ·
**Accounting** (income/expense ledger, P&L, AR/AP) · Dashboard (KPIs, charts) ·
Reports (revenue, service, inventory, dead-stock, customer, mechanic, appointment → PDF/Excel/CSV) ·
Notifications · Multi-Branch.

> Currency is **LKR (Rs)** throughout; UI uses a clean blue palette, a categorized collapsible
> sidebar, a live system clock, and toast notifications for every action. Most destructive
> actions are **reversible** (restore/un-void/un-cancel/reactivate). The app is a **PWA** with
> an offline POS-checkout queue that auto-syncs on reconnect.

Cross-cutting: JWT access/refresh with rotation, 7-role RBAC, rate limiting, Helmet,
global validation, global exception handling, audit logging, pagination/filter/sort/search.

---

## Quick Start (Local)

### Prerequisites
- Node.js 20+ (tested on 24)
- Docker (for PostgreSQL)

### 1. Start the database
```bash
cp .env.example .env
docker compose up -d postgres
```

### 2. Backend
```bash
cd backend
cp .env.example .env
npm install
npm run prisma:migrate      # apply migrations
npm run prisma:seed         # seed demo data + users
npm run start:dev           # http://localhost:4000/api/v1
```
Swagger UI: **http://localhost:4000/api/docs**

### 3. Frontend
```bash
cd frontend
cp .env.example .env.local
npm install
npm run dev                 # http://localhost:3000
```

### Demo Accounts (password: `Admin@123`)
| Email | Role |
|-------|------|
| admin@vsms.local | Super Admin |
| manager@vsms.local | Branch Manager |
| advisor@vsms.local | Service Advisor |
| mechanic@vsms.local · mechanic2@ · mechanic3@ | Mechanic |
| cashier@vsms.local | Cashier |
| inventory@vsms.local | Inventory Manager |

The seed loads realistic **Sri Lankan** data across two branches (Colombo, Kandy):
10 customers with vehicles, 3 technicians, 12 parts, 4 suppliers, workshop bays,
appointments, work orders, invoices/payments (multi-month), inspections, warranties,
reminders, communication logs and a service package. Re-run anytime with
`cd backend && npx prisma db seed` (clears and repopulates).

---

## Full Docker Run

```bash
docker compose --profile app up --build
# frontend :3000 · backend :4000 · postgres :5432
```

---

## Testing

```bash
# Backend
cd backend
npm test            # unit tests
npm run test:cov    # with coverage
npm run test:e2e    # e2e (needs DB running + seeded)

# Frontend
cd frontend
npx playwright install   # first time only
npm run test:e2e         # needs backend + frontend running
```

---

## Documentation

- [Architecture](docs/ARCHITECTURE.md)
- [Database ERD](docs/ERD.md)
- [API Guide](docs/API.md)
- [Deployment Guide](docs/DEPLOYMENT.md)
- [User Manual](docs/USER_MANUAL.md)
- [Admin Manual](docs/ADMIN_MANUAL.md)
- [Audit Report](docs/AUDIT_REPORT.md)

---

## License

MIT — free to use and modify.
