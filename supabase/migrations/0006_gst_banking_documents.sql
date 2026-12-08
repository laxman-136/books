-- ============================================================================
-- 0006_gst_banking_documents.sql
-- NAGATERRA BOOKS: GST Tax Ledger, Banking & Reconciliation, Documents
-- ============================================================================

-- Granular GST / Tax Transactions Ledger
CREATE TABLE public.tax_transactions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  financial_year_id UUID NOT NULL REFERENCES public.financial_years(id),
  transaction_date DATE NOT NULL,
  source_type TEXT NOT NULL CHECK (source_type IN ('sales_invoice', 'purchase_bill', 'expense', 'credit_note', 'debit_note', 'journal_entry')),
  source_id UUID NOT NULL,
  document_number TEXT NOT NULL,
  party_id UUID REFERENCES public.parties(id),
  party_gstin TEXT,
  supply_direction TEXT NOT NULL CHECK (supply_direction IN ('output', 'input')),
  supply_category TEXT NOT NULL CHECK (supply_category IN ('b2b', 'b2c', 'export_lut', 'export_igst', 'import_goods', 'import_services', 'rcm', 'exempt', 'nil_rated')),
  place_of_supply_state CHAR(2),
  hsn_sac_code TEXT,
  tax_rate_percent NUMERIC(8,4) NOT NULL DEFAULT 0,
  taxable_value_base NUMERIC(18,4) NOT NULL DEFAULT 0,
  cgst_base NUMERIC(18,4) NOT NULL DEFAULT 0,
  sgst_base NUMERIC(18,4) NOT NULL DEFAULT 0,
  igst_base NUMERIC(18,4) NOT NULL DEFAULT 0,
  utgst_base NUMERIC(18,4) NOT NULL DEFAULT 0,
  cess_base NUMERIC(18,4) NOT NULL DEFAULT 0,
  is_reverse_charge BOOLEAN NOT NULL DEFAULT false,
  is_itc_eligible BOOLEAN NOT NULL DEFAULT true,
  journal_entry_id UUID REFERENCES public.journal_entries(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_tax_transactions_org_date ON public.tax_transactions(organization_id, transaction_date);
CREATE INDEX idx_tax_transactions_direction ON public.tax_transactions(organization_id, supply_direction, supply_category);

-- Bank & Cash Accounts
CREATE TABLE public.bank_accounts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  account_id UUID NOT NULL REFERENCES public.accounts(id),
  account_kind TEXT NOT NULL DEFAULT 'bank' CHECK (account_kind IN ('bank', 'cash', 'ee_fc', 'od_cc')),
  account_name TEXT NOT NULL,
  bank_name TEXT,
  account_number_masked TEXT,
  ifsc_code TEXT,
  swift_code TEXT,
  branch_name TEXT,
  currency_code CHAR(3) NOT NULL DEFAULT 'INR',
  opening_balance NUMERIC(18,4) NOT NULL DEFAULT 0,
  statement_import_template JSONB,
  is_default BOOLEAN NOT NULL DEFAULT false,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (organization_id, account_id)
);

CREATE TRIGGER trg_bank_accounts_updated_at
  BEFORE UPDATE ON public.bank_accounts
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Bank Reconciliations
CREATE TABLE public.bank_reconciliations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  bank_account_id UUID NOT NULL REFERENCES public.bank_accounts(id) ON DELETE CASCADE,
  statement_start_date DATE NOT NULL,
  statement_end_date DATE NOT NULL,
  opening_statement_balance NUMERIC(18,4) NOT NULL DEFAULT 0,
  closing_statement_balance NUMERIC(18,4) NOT NULL DEFAULT 0,
  book_balance NUMERIC(18,4) NOT NULL DEFAULT 0,
  difference_amount NUMERIC(18,4) NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'in_progress' CHECK (status IN ('in_progress', 'completed')),
  completed_by UUID REFERENCES auth.users(id),
  completed_at TIMESTAMPTZ,
  created_by UUID REFERENCES auth.users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TRIGGER trg_bank_reconciliations_updated_at
  BEFORE UPDATE ON public.bank_reconciliations
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Imported Bank Statement Lines
CREATE TABLE public.bank_statement_lines (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  reconciliation_id UUID NOT NULL REFERENCES public.bank_reconciliations(id) ON DELETE CASCADE,
  bank_account_id UUID NOT NULL REFERENCES public.bank_accounts(id) ON DELETE CASCADE,
  txn_date DATE NOT NULL,
  value_date DATE,
  description TEXT NOT NULL,
  reference_no TEXT,
  debit_amount NUMERIC(18,4) NOT NULL DEFAULT 0,
  credit_amount NUMERIC(18,4) NOT NULL DEFAULT 0,
  running_balance NUMERIC(18,4),
  line_hash TEXT NOT NULL,
  match_status TEXT NOT NULL DEFAULT 'unmatched' CHECK (match_status IN ('unmatched', 'suggested', 'reconciled', 'duplicate', 'ignored')),
  matched_journal_line_id UUID REFERENCES public.journal_entry_lines(id),
  reconciled_by UUID REFERENCES auth.users(id),
  reconciled_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (organization_id, bank_account_id, line_hash)
);

-- Centralized Document Library Metadata
CREATE TABLE public.documents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  file_name TEXT NOT NULL,
  mime_type TEXT NOT NULL,
  size_bytes BIGINT NOT NULL CHECK (size_bytes > 0),
  category TEXT NOT NULL CHECK (
    category IN (
      'sales_invoice', 'purchase_invoice', 'payment_receipt', 'supplier_quotation',
      'customer_quotation', 'packing_list', 'shipping_bill', 'bill_of_lading',
      'certificate', 'customs_document', 'bank_statement', 'expense_receipt', 'other'
    )
  ),
  storage_provider TEXT NOT NULL DEFAULT 'supabase' CHECK (storage_provider IN ('supabase', 'r2')),
  bucket_name TEXT NOT NULL,
  object_key TEXT NOT NULL UNIQUE,
  entity_type TEXT,
  entity_id UUID,
  tags TEXT[] DEFAULT '{}',
  notes TEXT,
  uploaded_by UUID REFERENCES auth.users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_documents_org_cat ON public.documents(organization_id, category);
CREATE INDEX idx_documents_entity ON public.documents(organization_id, entity_type, entity_id);

CREATE TRIGGER trg_documents_updated_at
  BEFORE UPDATE ON public.documents
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
