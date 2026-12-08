-- ============================================================================
-- 0004_sales_purchases_payments.sql
-- NAGATERRA BOOKS: Sales, Purchases, Receipts, Payments, Allocations, Expenses
-- ============================================================================

-- Sales Quotations & Sales Orders
CREATE TABLE public.sales_orders (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  financial_year_id UUID NOT NULL REFERENCES public.financial_years(id),
  order_number TEXT NOT NULL,
  order_kind TEXT NOT NULL DEFAULT 'order' CHECK (order_kind IN ('quotation', 'order', 'delivery_note')),
  order_date DATE NOT NULL,
  valid_until DATE,
  party_id UUID NOT NULL REFERENCES public.parties(id),
  is_export BOOLEAN NOT NULL DEFAULT false,
  currency_code CHAR(3) NOT NULL DEFAULT 'INR',
  exchange_rate NUMERIC(18,6) NOT NULL DEFAULT 1.000000,
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'confirmed', 'partially_invoiced', 'invoiced', 'cancelled')),
  subtotal_fc NUMERIC(18,4) NOT NULL DEFAULT 0,
  tax_fc NUMERIC(18,4) NOT NULL DEFAULT 0,
  total_fc NUMERIC(18,4) NOT NULL DEFAULT 0,
  total_base NUMERIC(18,4) NOT NULL DEFAULT 0,
  notes TEXT,
  created_by UUID REFERENCES auth.users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (organization_id, order_number)
);

CREATE TRIGGER trg_sales_orders_updated_at
  BEFORE UPDATE ON public.sales_orders
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Sales Invoices (Domestic Tax Invoices, Export Invoices, Credit Notes, Returns)
CREATE TABLE public.sales_invoices (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  financial_year_id UUID NOT NULL REFERENCES public.financial_years(id),
  sales_order_id UUID REFERENCES public.sales_orders(id),
  invoice_number TEXT NOT NULL,
  document_type TEXT NOT NULL DEFAULT 'invoice' CHECK (document_type IN ('invoice', 'export_invoice', 'credit_note', 'sales_return')),
  original_invoice_id UUID REFERENCES public.sales_invoices(id),
  invoice_date DATE NOT NULL,
  due_date DATE,
  party_id UUID NOT NULL REFERENCES public.parties(id),
  customer_gstin TEXT,
  place_of_supply_state CHAR(2),
  billing_address TEXT,
  shipping_address TEXT,
  is_export BOOLEAN NOT NULL DEFAULT false,
  export_type TEXT CHECK (export_type IN ('lut_zero_rated', 'with_igst')),
  currency_code CHAR(3) NOT NULL DEFAULT 'INR',
  exchange_rate NUMERIC(18,6) NOT NULL DEFAULT 1.000000 CHECK (exchange_rate > 0),
  payment_terms TEXT,
  subtotal_fc NUMERIC(18,4) NOT NULL DEFAULT 0,
  discount_fc NUMERIC(18,4) NOT NULL DEFAULT 0,
  taxable_fc NUMERIC(18,4) NOT NULL DEFAULT 0,
  cgst_base NUMERIC(18,4) NOT NULL DEFAULT 0,
  sgst_base NUMERIC(18,4) NOT NULL DEFAULT 0,
  igst_base NUMERIC(18,4) NOT NULL DEFAULT 0,
  tax_fc NUMERIC(18,4) NOT NULL DEFAULT 0,
  total_fc NUMERIC(18,4) NOT NULL DEFAULT 0,
  total_base NUMERIC(18,4) NOT NULL DEFAULT 0,
  paid_base NUMERIC(18,4) NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'reviewed', 'posted', 'reversed', 'cancelled')),
  journal_entry_id UUID REFERENCES public.journal_entries(id),
  notes TEXT,
  created_by UUID REFERENCES auth.users(id),
  posted_by UUID REFERENCES auth.users(id),
  posted_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (organization_id, invoice_number)
);

CREATE INDEX idx_sales_invoices_org_date ON public.sales_invoices(organization_id, invoice_date DESC);
CREATE INDEX idx_sales_invoices_party ON public.sales_invoices(organization_id, party_id);

CREATE TRIGGER trg_sales_invoices_updated_at
  BEFORE UPDATE ON public.sales_invoices
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE public.sales_invoice_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  sales_invoice_id UUID NOT NULL REFERENCES public.sales_invoices(id) ON DELETE CASCADE,
  line_number INTEGER NOT NULL,
  product_id UUID REFERENCES public.products(id),
  warehouse_id UUID REFERENCES public.warehouses(id),
  sku TEXT,
  description TEXT NOT NULL,
  hsn_sac_code TEXT,
  quantity NUMERIC(18,4) NOT NULL CHECK (quantity > 0),
  unit_code TEXT NOT NULL DEFAULT 'PCS',
  rate_fc NUMERIC(18,4) NOT NULL CHECK (rate_fc >= 0),
  discount_fc NUMERIC(18,4) NOT NULL DEFAULT 0,
  taxable_fc NUMERIC(18,4) NOT NULL DEFAULT 0,
  tax_rate_id UUID REFERENCES public.tax_rates(id),
  gst_rate_percent NUMERIC(8,4) NOT NULL DEFAULT 0,
  cgst_base NUMERIC(18,4) NOT NULL DEFAULT 0,
  sgst_base NUMERIC(18,4) NOT NULL DEFAULT 0,
  igst_base NUMERIC(18,4) NOT NULL DEFAULT 0,
  line_total_fc NUMERIC(18,4) NOT NULL DEFAULT 0,
  line_total_base NUMERIC(18,4) NOT NULL DEFAULT 0,
  batch_number TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Purchase Orders
CREATE TABLE public.purchase_orders (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  financial_year_id UUID NOT NULL REFERENCES public.financial_years(id),
  order_number TEXT NOT NULL,
  order_date DATE NOT NULL,
  expected_date DATE,
  party_id UUID NOT NULL REFERENCES public.parties(id),
  is_import BOOLEAN NOT NULL DEFAULT false,
  currency_code CHAR(3) NOT NULL DEFAULT 'INR',
  exchange_rate NUMERIC(18,6) NOT NULL DEFAULT 1.000000,
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'confirmed', 'partially_billed', 'billed', 'cancelled')),
  total_fc NUMERIC(18,4) NOT NULL DEFAULT 0,
  total_base NUMERIC(18,4) NOT NULL DEFAULT 0,
  notes TEXT,
  created_by UUID REFERENCES auth.users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (organization_id, order_number)
);

CREATE TRIGGER trg_purchase_orders_updated_at
  BEFORE UPDATE ON public.purchase_orders
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Purchase Bills (Domestic Bills, Import Invoices, Debit Notes, Purchase Returns)
CREATE TABLE public.purchase_bills (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  financial_year_id UUID NOT NULL REFERENCES public.financial_years(id),
  purchase_order_id UUID REFERENCES public.purchase_orders(id),
  bill_number TEXT NOT NULL,
  supplier_invoice_number TEXT,
  document_type TEXT NOT NULL DEFAULT 'bill' CHECK (document_type IN ('bill', 'import_bill', 'debit_note', 'purchase_return')),
  original_bill_id UUID REFERENCES public.purchase_bills(id),
  bill_date DATE NOT NULL,
  due_date DATE,
  party_id UUID NOT NULL REFERENCES public.parties(id),
  supplier_gstin TEXT,
  is_import BOOLEAN NOT NULL DEFAULT false,
  is_reverse_charge BOOLEAN NOT NULL DEFAULT false,
  currency_code CHAR(3) NOT NULL DEFAULT 'INR',
  exchange_rate NUMERIC(18,6) NOT NULL DEFAULT 1.000000 CHECK (exchange_rate > 0),
  payment_terms TEXT,
  subtotal_fc NUMERIC(18,4) NOT NULL DEFAULT 0,
  discount_fc NUMERIC(18,4) NOT NULL DEFAULT 0,
  freight_base NUMERIC(18,4) NOT NULL DEFAULT 0,
  other_charges_base NUMERIC(18,4) NOT NULL DEFAULT 0,
  cgst_base NUMERIC(18,4) NOT NULL DEFAULT 0,
  sgst_base NUMERIC(18,4) NOT NULL DEFAULT 0,
  igst_base NUMERIC(18,4) NOT NULL DEFAULT 0,
  total_fc NUMERIC(18,4) NOT NULL DEFAULT 0,
  total_base NUMERIC(18,4) NOT NULL DEFAULT 0,
  paid_base NUMERIC(18,4) NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'reviewed', 'posted', 'reversed', 'cancelled')),
  journal_entry_id UUID REFERENCES public.journal_entries(id),
  notes TEXT,
  created_by UUID REFERENCES auth.users(id),
  posted_by UUID REFERENCES auth.users(id),
  posted_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (organization_id, bill_number)
);

CREATE INDEX idx_purchase_bills_org_date ON public.purchase_bills(organization_id, bill_date DESC);

CREATE TRIGGER trg_purchase_bills_updated_at
  BEFORE UPDATE ON public.purchase_bills
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE public.purchase_bill_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  purchase_bill_id UUID NOT NULL REFERENCES public.purchase_bills(id) ON DELETE CASCADE,
  line_number INTEGER NOT NULL,
  product_id UUID REFERENCES public.products(id),
  warehouse_id UUID REFERENCES public.warehouses(id),
  description TEXT NOT NULL,
  hsn_sac_code TEXT,
  quantity NUMERIC(18,4) NOT NULL CHECK (quantity > 0),
  unit_code TEXT NOT NULL DEFAULT 'PCS',
  rate_fc NUMERIC(18,4) NOT NULL CHECK (rate_fc >= 0),
  discount_fc NUMERIC(18,4) NOT NULL DEFAULT 0,
  taxable_fc NUMERIC(18,4) NOT NULL DEFAULT 0,
  tax_rate_id UUID REFERENCES public.tax_rates(id),
  gst_rate_percent NUMERIC(8,4) NOT NULL DEFAULT 0,
  cgst_base NUMERIC(18,4) NOT NULL DEFAULT 0,
  sgst_base NUMERIC(18,4) NOT NULL DEFAULT 0,
  igst_base NUMERIC(18,4) NOT NULL DEFAULT 0,
  allocated_landed_cost_base NUMERIC(18,4) NOT NULL DEFAULT 0,
  line_total_fc NUMERIC(18,4) NOT NULL DEFAULT 0,
  line_total_base NUMERIC(18,4) NOT NULL DEFAULT 0,
  batch_number TEXT,
  expiry_date DATE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Customer Receipts
CREATE TABLE public.receipts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  financial_year_id UUID NOT NULL REFERENCES public.financial_years(id),
  receipt_number TEXT NOT NULL,
  receipt_date DATE NOT NULL,
  party_id UUID NOT NULL REFERENCES public.parties(id),
  deposit_account_id UUID NOT NULL REFERENCES public.accounts(id),
  payment_method TEXT NOT NULL DEFAULT 'bank_transfer' CHECK (payment_method IN ('cash', 'bank_transfer', 'upi', 'cheque', 'card', 'wire_swift', 'other')),
  reference_number TEXT,
  currency_code CHAR(3) NOT NULL DEFAULT 'INR',
  exchange_rate NUMERIC(18,6) NOT NULL DEFAULT 1.000000 CHECK (exchange_rate > 0),
  amount_fc NUMERIC(18,4) NOT NULL CHECK (amount_fc > 0),
  amount_base NUMERIC(18,4) NOT NULL CHECK (amount_base > 0),
  unallocated_base NUMERIC(18,4) NOT NULL DEFAULT 0,
  is_advance BOOLEAN NOT NULL DEFAULT false,
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'posted', 'reversed')),
  journal_entry_id UUID REFERENCES public.journal_entries(id),
  notes TEXT,
  created_by UUID REFERENCES auth.users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (organization_id, receipt_number)
);

CREATE TRIGGER trg_receipts_updated_at
  BEFORE UPDATE ON public.receipts
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Supplier Payments
CREATE TABLE public.payments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  financial_year_id UUID NOT NULL REFERENCES public.financial_years(id),
  payment_number TEXT NOT NULL,
  payment_date DATE NOT NULL,
  party_id UUID NOT NULL REFERENCES public.parties(id),
  payment_account_id UUID NOT NULL REFERENCES public.accounts(id),
  payment_method TEXT NOT NULL DEFAULT 'bank_transfer' CHECK (payment_method IN ('cash', 'bank_transfer', 'upi', 'cheque', 'card', 'wire_swift', 'other')),
  reference_number TEXT,
  currency_code CHAR(3) NOT NULL DEFAULT 'INR',
  exchange_rate NUMERIC(18,6) NOT NULL DEFAULT 1.000000 CHECK (exchange_rate > 0),
  amount_fc NUMERIC(18,4) NOT NULL CHECK (amount_fc > 0),
  amount_base NUMERIC(18,4) NOT NULL CHECK (amount_base > 0),
  unallocated_base NUMERIC(18,4) NOT NULL DEFAULT 0,
  is_advance BOOLEAN NOT NULL DEFAULT false,
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'posted', 'reversed')),
  journal_entry_id UUID REFERENCES public.journal_entries(id),
  notes TEXT,
  created_by UUID REFERENCES auth.users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (organization_id, payment_number)
);

CREATE TRIGGER trg_payments_updated_at
  BEFORE UPDATE ON public.payments
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Payment & Receipt Allocations (supports partial, multi-invoice, realised FX difference)
CREATE TABLE public.payment_allocations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  allocation_date DATE NOT NULL,
  receipt_id UUID REFERENCES public.receipts(id) ON DELETE CASCADE,
  payment_id UUID REFERENCES public.payments(id) ON DELETE CASCADE,
  sales_invoice_id UUID REFERENCES public.sales_invoices(id) ON DELETE CASCADE,
  purchase_bill_id UUID REFERENCES public.purchase_bills(id) ON DELETE CASCADE,
  allocated_fc NUMERIC(18,4) NOT NULL CHECK (allocated_fc > 0),
  allocated_base NUMERIC(18,4) NOT NULL CHECK (allocated_base > 0),
  realised_fx_diff_base NUMERIC(18,4) NOT NULL DEFAULT 0,
  fx_journal_entry_id UUID REFERENCES public.journal_entries(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK ((receipt_id IS NOT NULL AND sales_invoice_id IS NOT NULL AND payment_id IS NULL AND purchase_bill_id IS NULL)
      OR (payment_id IS NOT NULL AND purchase_bill_id IS NOT NULL AND receipt_id IS NULL AND sales_invoice_id IS NULL))
);

-- Expenses
CREATE TABLE public.expenses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  financial_year_id UUID NOT NULL REFERENCES public.financial_years(id),
  expense_number TEXT NOT NULL,
  expense_date DATE NOT NULL,
  party_id UUID REFERENCES public.parties(id),
  expense_account_id UUID NOT NULL REFERENCES public.accounts(id),
  payment_account_id UUID REFERENCES public.accounts(id),
  category TEXT NOT NULL,
  payment_status TEXT NOT NULL DEFAULT 'paid' CHECK (payment_status IN ('paid', 'unpaid')),
  currency_code CHAR(3) NOT NULL DEFAULT 'INR',
  exchange_rate NUMERIC(18,6) NOT NULL DEFAULT 1.000000,
  amount_fc NUMERIC(18,4) NOT NULL CHECK (amount_fc > 0),
  tax_rate_id UUID REFERENCES public.tax_rates(id),
  cgst_base NUMERIC(18,4) NOT NULL DEFAULT 0,
  sgst_base NUMERIC(18,4) NOT NULL DEFAULT 0,
  igst_base NUMERIC(18,4) NOT NULL DEFAULT 0,
  total_base NUMERIC(18,4) NOT NULL CHECK (total_base > 0),
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'posted', 'reversed')),
  journal_entry_id UUID REFERENCES public.journal_entries(id),
  notes TEXT,
  created_by UUID REFERENCES auth.users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (organization_id, expense_number)
);

CREATE TRIGGER trg_expenses_updated_at
  BEFORE UPDATE ON public.expenses
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
