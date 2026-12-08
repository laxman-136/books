# NAGATERRA BOOKS

**NAGATERRA BOOKS** is a production-oriented, double-entry accounting, inventory, GST, and international trade (import/export) ERP built for **NAGATERRA** ([nagaterraglobaltrade.com](https://www.nagaterraglobaltrade.com)).

## Key Capabilities

- **Double-Entry Accounting Engine**: Immutable posted journals, `Total Debit = Total Credit` enforcement in both TypeScript (`decimal.js`) and PostgreSQL PL/pgSQL RPCs, reversal-only corrections, Chart of Accounts, General Ledger, Period Locking, and Dual-Basis Reporting (Accrual vs. Cash).
- **Sales & Purchases**: Tax invoices, export invoices, credit/debit notes, purchase bills, customer receipts, invoice allocations, and printable NAGATERRA-branded PDF invoices.
- **Inventory Management**: Multi-warehouse derived stock balances (`stock_balances` view over immutable `stock_movements`), Weighted Average Costing (WAC), batch/expiry tracking, and negative stock prevention with configurable override.
- **Import & Export + Multi-Currency**: Import/export shipment tracking with Incoterms (`EXW`–`DDP`), historical FX rate store (`INR`, `USD`, `EUR`, `AED`, `GBP`), realised FX gain/loss calculation, and Landed Cost Capitalization (`quantity`, `value`, `weight`, `volume`, `manual`) without double-counting expenses.
- **Indian GST & Banking**: CGST/SGST/UTGST/IGST computation, Place of Supply rules, LUT zero-rated exports, Reverse Charge (RCM), GSTR-3B & HSN summaries, CSV/Excel exports, and Bank Statement CSV import with duplicate detection.
- **Document Vault**: Private object storage via configurable adapter (`Supabase Storage` or `Cloudflare R2`) with expiring signed URLs.

## Architecture & Documentation

- [System Architecture](docs/ARCHITECTURE.md)
- [Database Schema](docs/DATABASE_SCHEMA.md)
- [Entity Relationship Diagram](docs/ERD.md)
- [Implementation Checklist & Assumptions](docs/IMPLEMENTATION_PLAN.md)

## Local Setup

### 1. Install Dependencies

```bash
npm install
```

### 2. Configure Environment Variables

Copy `.env.example` to `.env.local` and fill in your credentials (never commit `.env.local`):

```bash
cp .env.example .env.local
```

Required variables:
- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_ANON_KEY`
- `SUPABASE_SERVICE_ROLE_KEY` (server-only, never exposed to browser)
- `STORAGE_PROVIDER` (`supabase` or `r2`)

### 3. Apply Database Migrations

Run the SQL files in `supabase/migrations/` sequentially (`0001_core_foundation.sql` through `0007_rls_and_atomic_rpcs.sql`) in your Supabase SQL Editor or via Supabase CLI:

```bash
supabase db push
```

Create a **private** storage bucket named `nagaterra-documents` in Supabase Storage (or Cloudflare R2).

### 4. Run Development Server & Checks

```bash
npm run dev
npm run typecheck
npm run lint
npm run test
npm run build
```

## Backup & Restoration Strategy

Do not rely solely on hosting provider snapshots. Run scheduled logical PostgreSQL backups using `pg_dump`:

```bash
# Backup full database schema + data
pg_dump "$DATABASE_URL" --format=custom --no-owner --no-privileges -f "nagaterra_books_$(date +%Y%m%d).dump"

# Restore into a target PostgreSQL instance
pg_restore --dbname="$TARGET_DATABASE_URL" --clean --if-exists --no-owner "nagaterra_books_YYYYMMDD.dump"
```

## Deployment

- **Vercel Hobby**: Connect the GitHub repository, configure environment variables in Project Settings, and deploy (`next build` / `next start`).
- **Hostinger (Node.js)**: Build with `npm run build` and run `npm run start` behind Node.js 22+ with all environment variables configured. No Vercel-specific runtime APIs are required.
