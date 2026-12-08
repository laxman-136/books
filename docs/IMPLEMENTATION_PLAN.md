# NAGATERRA BOOKS — Development Phase Checklist & Plan

## Development Phases

- [x] **Phase 1 — Foundation**
  - [x] Project scaffolding (`package.json`, TypeScript strict mode, Tailwind CSS v4, Vitest)
  - [x] Architecture, Schema, ERD, and Environment configuration
  - [x] Supabase SQL Migrations (`0001`–`0007`) with RLS & atomic RPCs
  - [x] Supabase clients (Browser, Server, Middleware, Server-only Admin) & Auth (`/login`)
  - [x] Brand Design System (`#173D32` Forest Green, `#102B24` Deep Green, `#C6A66B` Champagne Gold, `#F8F6EF` Ivory), Light & Dark themes
  - [x] Collapsible 14-module ERP Sidebar, Top Header, Breadcrumbs, Empty States, Reusable UI primitives

- [x] **Phase 2 — Accounting Engine (Highest Priority)**
  - [x] `decimal.js` arithmetic & Indian currency formatting (`₹1,23,456.00`)
  - [x] Double-entry journal engine, validation (`Total Debit === Total Credit`), lifecycle (`draft -> reviewed -> posted -> reversed`)
  - [x] Default NAGATERRA Chart of Accounts (Assets, Liabilities, Equity, Income, Expenses)
  - [x] General Ledger, Opening Balances, Contra/Adjustment/Reversal/Closing entries
  - [x] Period locking & financial-year schema/checks
  - [x] Dual basis engine (Accrual vs Cash-basis reporting)
  - [x] Audit log service & Accounting unit tests (`tests/accounting.test.ts`)

- [x] **Phase 3 — Business Operations**
  - [x] Party Master (Customers, Suppliers, Transporters, Customs Agents)
  - [x] Product Master + Units + HSN/SAC
  - [x] Sales Module (Tax Invoices, Export Invoices, Credit Notes, Returns, Printable PDF Invoice)
  - [x] Purchase Module (Domestic & Import Bills, Freight & GST)
  - [x] Customer Receipts & Invoice Allocation with FX gain/loss
  - [x] Expense Management + GL auto-posting

- [x] **Phase 4 — Inventory Management**
  - [x] Warehouses & Opening Stock
  - [x] Immutable Stock Movements ledger & derived `stock_balances` view
  - [x] Weighted Average Cost (WAC) engine & unit tests (`tests/inventory.test.ts`)
  - [x] Batch & Expiry tracking, Stock Adjustments, Negative stock guard with override

- [x] **Phase 5 — International Trade & Multi-Currency**
  - [x] Currencies (`INR`, `USD`, `EUR`, `AED`, `GBP`) & Historical Exchange Rate store
  - [x] Realised FX Gain/Loss calculations
  - [x] Import Shipments & Export Shipments (Incoterms, Ports, Status workflow)
  - [x] Landed Cost Calculator (Quantity, Value, Weight, Volume) updating Inventory Valuation without double-counting (`tests/trade-fx.test.ts`)

- [x] **Phase 6 — GST & Banking**
  - [x] Indian GST Engine (CGST/SGST/UTGST/IGST, Place of Supply, RCM, Zero-rated exports, Exempt) (`tests/gst.test.ts`)
  - [x] GSTR-3B preparation summary, HSN summary, CSV/Excel exports
  - [x] Bank & Cash Accounts, CSV statement import, duplicate detection (`tests/banking.test.ts`)

- [x] **Phase 7 — Financial Reports & Dashboard**
  - [x] Live Database-backed Dashboard (12 KPIs, Charts, Overdue/Low-stock/Pending Shipments, Empty State)
  - [x] Trial Balance, Profit & Loss (Accrual/Cash), Balance Sheet, Cash Flow, AR/AP, Trade Profitability
  - [x] Centralized Document Management (Supabase Storage / Cloudflare R2 with private signed URLs) & Settings module

- [x] **Phase 8 — Finalization & Live Deployment**
  - [x] Typecheck, ESLint, Vitest unit tests (6 files, 16 tests), Production Next.js build
  - [x] Applied SQL migrations (`0001`–`0007`) to live Supabase project & configured `.env.local`
  - [x] End-to-end live DB/browser QA completed across Settings (logo + statutory validation), Accounting, Parties, Products/Services, Purchases, Inventory, Sales & Printable Invoices, and Multi-Currency Auto FX
  - [ ] Vercel Hobby / Hostinger production deployment with environment variables configured

## Documented Accounting Assumptions

1. **GST on Exports**: Exports under LUT/Bond are treated as Zero-Rated Supplies (0% IGST charged on export invoice, ITC eligible for refund/offset); exports with payment of IGST remain configurable per invoice.
2. **Inventory Costing**: Perpetual inventory system is used by default—purchasing inventory debits `Inventory Asset` (not `Purchases` expense), and posting a sales invoice debits `Cost of Goods Sold` and credits `Inventory Asset` at current Weighted Average Cost (WAC).
3. **Landed Cost**: Freight, customs duty, insurance, and clearance charges capitalized into an import shipment's Landed Cost are credited to a `Landed Cost Clearing / Accrued Trade Charges` or `Accounts Payable` account and debited to `Inventory Asset`, ensuring zero double-counting in Expenses.
4. **Cash-Basis Reporting**: Derived strictly from settled cash/bank movements (`receipts`, `payments`, `payment_allocations`, and direct cash/bank journal lines) without altering posted accrual journal entries.
