# NAGATERRA BOOKS — Database Schema Specification

All tables reside in PostgreSQL (`public` schema) with:
- **Primary Keys**: `id UUID PRIMARY KEY DEFAULT gen_random_uuid()`
- **Multi-tenant Isolation**: `organization_id UUID NOT NULL REFERENCES organizations(id)`
- **Financial Types**: `NUMERIC(18,4)` for currency amounts and quantities, `NUMERIC(18,6)` for exchange rates and unit costs. Zero `FLOAT` / `DOUBLE PRECISION` columns.
- **Audit Timestamps**: `created_at TIMESTAMPTZ NOT NULL DEFAULT now()`, `updated_at TIMESTAMPTZ NOT NULL DEFAULT now()` maintained via trigger.

## Domain Table Groups

### 1. Core & Security
- `organizations`: Legal entity container (NAGATERRA).
- `roles` & `permissions` & `role_permissions`: RBAC definitions (`owner`, `accountant`, `operations`, `viewer`).
- `user_profiles`: Links `auth.users` to `organization_id` and `role_id`.
- `company_settings`: Legal name, GSTIN, PAN, state code, logo storage key, invoice footer, default base currency (`INR`), accounting basis preference.
- `application_settings`: Storage provider, decimal precision, negative stock override flag, costing method (`wac`, `fifo_planned`).
- `financial_years`: Start/end dates, status (`open`, `closed`), `is_locked`, `locked_until_date`.
- `document_sequences`: Per-FY prefix/number sequences (e.g., `NG-INV-2627-0001`).
- `audit_logs`: Immutable append-only trail (`entity_type`, `entity_id`, `action`, `before_data`, `after_data`, `actor_id`, `ip_address`).

### 2. Accounting Engine
- `accounts`: Hierarchical Chart of Accounts (`code`, `name`, `account_type`: `asset|liability|equity|income|expense`, `category`, `parent_id`, `normal_balance`: `debit|credit`, `is_system`, `is_active`, `currency_code`).
- `journal_entries`: Header (`entry_number`, `entry_date`, `financial_year_id`, `entry_type`: `standard|opening|contra|adjustment|reversal|closing|sales|purchase|payment|receipt|expense|landed_cost|fx_revaluation`, `status`: `draft|reviewed|posted|reversed`, `source_type`, `source_id`, `reversal_of_id`, `reversed_by_id`, `idempotency_key`, `currency_code`, `exchange_rate`, `narration`, `posted_at`, `posted_by`).
- `journal_entry_lines`: Lines (`journal_entry_id`, `line_number`, `account_id`, `party_id`, `description`, `debit_fc`, `credit_fc`, `debit_base`, `credit_base`, `currency_code`, `exchange_rate`).
  - Constraint: `debit_base >= 0 AND credit_base >= 0 AND NOT (debit_base > 0 AND credit_base > 0)`.
  - Posting trigger/RPC validates `SUM(debit_base) = SUM(credit_base)` and `SUM(debit_base) > 0`.

### 3. Parties, Products & Inventory
- `parties`: Customers, suppliers, transporters, customs agents (`party_type`, `name`, `company_name`, `gstin`, `pan`, `state_code`, `country`, `currency_code`, `payment_terms_days`, `credit_limit`, `opening_balance`, `opening_balance_type`).
- `party_addresses`: Multiple billing/shipping/port addresses per party.
- `product_categories`, `units` (`KG`, `MT`, `PCS`, `BOX`, `BAG`, `LTR`), `warehouses`.
- `products`: SKU, name, HSN/SAC, `product_type` (`goods|service`), `unit_id`, `default_tax_rate_id`, `purchase_price`, `sales_price`, `reorder_level`, `track_inventory`, `track_batches`, `track_expiry`, `inventory_account_id`, `cogs_account_id`, `sales_account_id`, `purchase_account_id`.
- `stock_movements`: Immutable ledger of every quantity & valuation change (`movement_date`, `product_id`, `warehouse_id`, `batch_number`, `expiry_date`, `movement_type`: `opening|purchase_in|sale_out|adjustment_in|adjustment_out|transfer_in|transfer_out|return_in|return_out|landed_cost_adj`, `quantity_delta`, `unit_cost`, `total_cost`, `source_type`, `source_id`, `journal_entry_id`).
- `stock_balances` (PostgreSQL VIEW / Materialized query): Derived directly by aggregating `stock_movements` (`SUM(quantity_delta)`, `SUM(total_cost)`, WAC = `SUM(total_cost) / NULLIF(SUM(quantity_delta), 0)`).

### 4. Sales, Purchases, Payments & Expenses
- `sales_orders`, `sales_invoices`, `sales_invoice_items`: Quotes, orders, domestic tax invoices, export invoices, delivery notes, credit notes, returns (`status`: `draft|reviewed|posted|reversed|cancelled`, `is_export`, `place_of_supply_state`, `currency_code`, `exchange_rate`, `subtotal_base`, `tax_base`, `total_base`, `paid_base`, `journal_entry_id`).
- `purchase_orders`, `purchase_bills`, `purchase_bill_items`: POs, domestic/import supplier bills, debit notes, returns (`is_import`, `reverse_charge`, `freight_base`, `other_charges_base`, `total_base`, `paid_base`, `journal_entry_id`).
- `receipts` & `payments` & `payment_allocations`: Customer receipts, supplier payments, advances, multi-invoice allocations, and realised FX gain/loss (`settlement_rate`, `realised_fx_diff_base`).
- `expenses`: Operational expenses with GST, vendor, category, payment account, receipt document link, and posted journal entry.

### 5. International Trade (Import/Export) & Multi-Currency
- `currencies` & `exchange_rates`: Historical FX rates with effective date and source (`manual|api`).
- `import_shipments` & `export_shipments`: Incoterms (`EXW..DDP`), port of loading, destination port, BL/AWB/Shipping Bill numbers, shipment status (`draft` through `completed`), foreign currency totals.
- `shipment_costs`: Individual freight, insurance, customs duty, clearance, port handling, local transport costs linked to an import/export shipment and supplier/payment.
- `landed_cost_allocations`: Allocation method (`quantity|value|weight|volume|manual`) distributing `shipment_costs` across `purchase_bill_items` and posting `landed_cost_adj` entries into `stock_movements` + inventory GL without double-counting.

### 6. GST, Banking & Documents
- `tax_rates`: Configurable GST slabs (`0%`, `5%`, `12%`, `18%`, `28%`, `Exempt`, `Zero-Rated`).
- `tax_transactions`: Granular CGST, SGST, IGST, UTGST, Cess ledger linked to invoices, bills, expenses, credit/debit notes, and RCM flags.
- `bank_accounts`: Bank & cash accounts linked 1:1 with a Chart of Accounts ledger account.
- `bank_reconciliations` & `bank_statement_lines`: CSV statement import templates, line matching against posted bank journal lines, duplicate flags, manual reconciliation approval.
- `documents`: Metadata for files stored in private Supabase Storage / Cloudflare R2 buckets (`storage_provider`, `object_key`, `mime_type`, `size_bytes`, `entity_type`, `entity_id`, `category`).
