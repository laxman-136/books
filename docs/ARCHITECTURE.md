# NAGATERRA BOOKS — System Architecture

## 1. Architectural Overview

**NAGATERRA BOOKS** is a double-entry accounting, inventory, GST, and international trade (import/export) ERP built for **NAGATERRA** (India).

The system enforces a strict 5-layer separation of concerns so that business logic and accounting invariants remain portable, deterministic, auditable, and completely independent of hosting providers (Vercel Hobby for development, Hostinger Node.js for production).

```
+-------------------------------------------------------------------------+
| 1. PRESENTATION LAYER (src/app, src/components)                         |
|    Next.js App Router, React Server Components, Client Forms,           |
|    shadcn/ui Design System, Print/PDF Templates, Recharts               |
+-------------------------------------------------------------------------+
                                   |
                                   v
+-------------------------------------------------------------------------+
| 2. APPLICATION / SERVICE LAYER (src/lib/services, Zod validators)       |
|    Server Actions & API Routes, AuthN/AuthZ checks, Audit logging,      |
|    Transaction orchestration, Idempotency guards                        |
+-------------------------------------------------------------------------+
                                   |
                                   v
+-------------------------------------------------------------------------+
| 3. DOMAIN & ACCOUNTING ENGINE (Pure TypeScript + decimal.js)            |
|    - src/lib/accounting: Double-entry rules, Ledger, Trial Balance,     |
|      P&L, Balance Sheet, Cash Flow (Accrual & Cash Basis), FX Gain/Loss |
|    - src/lib/gst: CGST/SGST/IGST/UTGST, HSN, GSTR-1, GSTR-3B            |
|    - src/lib/inventory: Weighted Average Cost (WAC), Stock guards       |
|    - src/lib/trade: Incoterms, Landed Cost Allocator, Shipment P&L      |
|    - src/lib/banking: Statement CSV templates, Reconciliation matcher   |
+-------------------------------------------------------------------------+
                                   |
                                   v
+-------------------------------------------------------------------------+
| 4. DATABASE LAYER (Supabase PostgreSQL + PL/pgSQL RPC + RLS)            |
|    UUID PKs, NUMERIC(18,4/6), Atomic posting RPCs, Period locking,      |
|    Immutable posted records, Organization-level Row Level Security      |
+-------------------------------------------------------------------------+
                                   |
                                   v
+-------------------------------------------------------------------------+
| 5. EXTERNAL INTEGRATIONS (Configurable Providers)                       |
|    - Storage: Supabase Storage (Private Bucket) or Cloudflare R2 (S3)   |
|    - Future-ready interfaces: FX Rate API, SMTP Email, WhatsApp, OCR    |
+-------------------------------------------------------------------------+
```

## 2. Core Engineering Principles

1. **No Floating-Point Arithmetic for Money**: Every monetary calculation in TypeScript uses `decimal.js` (`Decimal`) with explicit rounding (`ROUND_HALF_UP`) and scale precision (2 decimals for presentation/INR, 4 decimals for line sub-totals, 6 decimals for FX rates and unit WAC). PostgreSQL stores all financial values in `NUMERIC(18,4)` / `NUMERIC(18,6)`.
2. **Database-Enforced Double Entry & Atomicity**:
   - Every posted journal entry is validated both in TypeScript and inside PostgreSQL (`post_journal_entry` / `post_sales_invoice` / `post_purchase_bill` PL/pgSQL functions).
   - `SUM(debit_base) = SUM(credit_base)` is strictly enforced before status transitions to `posted`.
   - Source documents, journal entries, tax transactions, and stock movements commit in a single PostgreSQL transaction.
3. **Immutability After Posting**:
   - Posted journal entries, posted invoices, posted bills, and posted stock movements cannot be edited or deleted (enforced at both service layer and PostgreSQL triggers).
   - Corrections use explicit **reversal** (`status = 'reversed'` + counter-journal) and replacement documents.
4. **Derived Truth (No Stale Balances)**:
   - Account balances, Trial Balance, P&L, Balance Sheet, Party outstanding balances, and Stock on Hand are derived from posted `journal_entry_lines` and `stock_movements` (never manually edited counters).
5. **Dual Basis Reporting (Accrual vs Cash)**:
   - Accrual reporting reads all posted journal entries in the date range.
   - Cash-basis reporting derives revenue and expenses from actual `payments`, `receipts`, `payment_allocations`, and direct cash/bank journal entries rather than mutating underlying accounting entries.
6. **Multi-Tenant Organization Isolation**:
   - Every table carries `organization_id` protected by PostgreSQL Row Level Security (RLS), enabling seamless expansion from 1 administrator to multiple users and role-based permissions (`owner`, `accountant`, `operations`, `viewer`).

## 3. Project Folder Structure

```
.
├── docs/
│   ├── ARCHITECTURE.md
│   ├── DATABASE_SCHEMA.md
│   ├── ERD.md
│   └── IMPLEMENTATION_PLAN.md
├── supabase/
│   └── migrations/
│       ├── 0001_core_foundation.sql
│       ├── 0002_accounting_engine.sql
│       ├── 0003_parties_products_inventory.sql
│       ├── 0004_sales_purchases_payments.sql
│       ├── 0005_trade_import_export.sql
│       ├── 0006_gst_banking_documents.sql
│       └── 0007_rls_and_atomic_rpcs.sql
├── src/
│   ├── app/
│   │   ├── (auth)/login/page.tsx
│   │   ├── (erp)/
│   │   │   ├── layout.tsx
│   │   │   ├── dashboard/page.tsx
│   │   │   ├── sales/
│   │   │   ├── purchases/
│   │   │   ├── banking/
│   │   │   ├── expenses/
│   │   │   ├── inventory/
│   │   │   ├── products/
│   │   │   ├── parties/
│   │   │   ├── import-export/
│   │   │   ├── accounting/
│   │   │   ├── gst/
│   │   │   ├── reports/
│   │   │   ├── documents/
│   │   │   └── settings/
│   │   ├── api/
│   │   │   ├── health/route.ts
│   │   │   ├── documents/upload/route.ts
│   │   │   ├── documents/[id]/signed-url/route.ts
│   │   │   └── exports/[type]/route.ts
│   │   ├── globals.css
│   │   └── layout.tsx
│   ├── components/
│   │   ├── ui/               # Reusable design system primitives
│   │   ├── layout/           # Sidebar, Header, Breadcrumbs, ThemeToggle
│   │   ├── shared/           # DataTable, MoneyDisplay, StatusBadge, EmptyState, ConfirmDialog
│   │   └── modules/          # Domain-specific interactive forms & views
│   └── lib/
│       ├── accounting/       # Pure double-entry engine, ledger, statements, FX
│       ├── gst/              # Indian GST rules, HSN, GSTR-1/3B builders
│       ├── inventory/        # WAC costing engine, stock guards
│       ├── trade/            # Landed cost allocation, shipment P&L
│       ├── banking/          # CSV parser, reconciliation matching
│       ├── export/           # CSV, Excel (ExcelJS), PDF print helpers
│       ├── storage/          # Supabase Storage & Cloudflare R2 adapters
│       ├── supabase/         # Browser, Server, Middleware, Server-only Admin clients
│       ├── services/         # Server-side DB & RPC services
│       ├── validators/       # Zod schemas shared across client & server
│       ├── constants/        # Defaults (INR, Indian states, GST codes, Incoterms)
│       └── utils/            # Decimal helpers, Indian number formatting (₹1,23,456.00)
├── tests/
│   ├── accounting.test.ts
│   ├── gst.test.ts
│   ├── inventory.test.ts
│   ├── trade-fx.test.ts
│   ├── banking.test.ts
│   └── validators.test.ts
├── .env.example
├── package.json
├── tsconfig.json
├── vitest.config.ts
└── README.md
```
