-- ============================================================================
-- 0007_rls_and_atomic_rpcs.sql
-- NAGATERRA BOOKS: Row Level Security & Atomic PL/pgSQL Accounting RPCs
-- ============================================================================

-- Helper: Returns organization IDs belonging to the authenticated user
CREATE OR REPLACE FUNCTION public.current_user_org_ids()
RETURNS SETOF UUID
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT organization_id
  FROM public.user_profiles
  WHERE user_id = auth.uid() AND is_active = true;
$$;

-- Enable RLS across all organization-scoped tables
ALTER TABLE public.organizations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.company_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.application_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.financial_years ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.document_sequences ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.accounts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.journal_entries ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.journal_entry_lines ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.parties ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.party_addresses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tax_rates ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.product_categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.units ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.warehouses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.products ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.stock_movements ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sales_orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sales_invoices ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sales_invoice_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.purchase_orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.purchase_bills ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.purchase_bill_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.receipts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payment_allocations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.expenses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.currencies ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.exchange_rates ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.import_shipments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.export_shipments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.shipment_costs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.landed_cost_allocations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tax_transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.bank_accounts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.bank_reconciliations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.bank_statement_lines ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.documents ENABLE ROW LEVEL SECURITY;

-- Policies
CREATE POLICY org_select ON public.organizations
  FOR SELECT USING (id IN (SELECT public.current_user_org_ids()));

CREATE POLICY profile_select ON public.user_profiles
  FOR SELECT USING (user_id = auth.uid() OR organization_id IN (SELECT public.current_user_org_ids()));

DO $$
DECLARE
  tbl TEXT;
  org_tables TEXT[] := ARRAY[
    'company_settings', 'application_settings', 'financial_years', 'document_sequences',
    'audit_logs', 'accounts', 'journal_entries', 'journal_entry_lines',
    'parties', 'party_addresses', 'tax_rates', 'product_categories', 'units',
    'warehouses', 'products', 'stock_movements', 'sales_orders', 'sales_invoices',
    'sales_invoice_items', 'purchase_orders', 'purchase_bills', 'purchase_bill_items',
    'receipts', 'payments', 'payment_allocations', 'expenses', 'currencies',
    'exchange_rates', 'import_shipments', 'export_shipments', 'shipment_costs',
    'landed_cost_allocations', 'tax_transactions', 'bank_accounts',
    'bank_reconciliations', 'bank_statement_lines', 'documents'
  ];
BEGIN
  FOREACH tbl IN ARRAY org_tables LOOP
    EXECUTE format(
      'CREATE POLICY %I ON public.%I FOR ALL USING (organization_id IN (SELECT public.current_user_org_ids())) WITH CHECK (organization_id IN (SELECT public.current_user_org_ids()))',
      'org_isolation_' || tbl, tbl
    );
  END LOOP;
END;
$$;

-- Period lock assertion helper
CREATE OR REPLACE FUNCTION public.assert_period_open(
  p_org_id UUID,
  p_fy_id UUID,
  p_entry_date DATE
)
RETURNS VOID
LANGUAGE plpgsql
AS $$
DECLARE
  v_fy RECORD;
BEGIN
  SELECT * INTO v_fy
  FROM public.financial_years
  WHERE id = p_fy_id AND organization_id = p_org_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Financial year not found for organization.';
  END IF;

  IF v_fy.status = 'closed' OR v_fy.is_locked THEN
    RAISE EXCEPTION 'Financial year % is closed or locked.', v_fy.code;
  END IF;

  IF p_entry_date < v_fy.start_date OR p_entry_date > v_fy.end_date THEN
    RAISE EXCEPTION 'Entry date % falls outside financial year % (% to %).', p_entry_date, v_fy.code, v_fy.start_date, v_fy.end_date;
  END IF;

  IF v_fy.locked_until_date IS NOT NULL AND p_entry_date <= v_fy.locked_until_date THEN
    RAISE EXCEPTION 'Period is locked up to %. Cannot post dated %.', v_fy.locked_until_date, p_entry_date;
  END IF;
END;
$$;

-- Atomic Journal Posting RPC
CREATE OR REPLACE FUNCTION public.post_journal_entry(
  p_entry_id UUID,
  p_actor_id UUID
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_entry RECORD;
  v_debit_sum NUMERIC(18,4);
  v_credit_sum NUMERIC(18,4);
  v_line_count INTEGER;
BEGIN
  SELECT * INTO v_entry
  FROM public.journal_entries
  WHERE id = p_entry_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Journal entry % not found.', p_entry_id;
  END IF;

  IF v_entry.status = 'posted' THEN
    RETURN p_entry_id; -- Idempotent return if already posted
  END IF;

  IF v_entry.status = 'reversed' THEN
    RAISE EXCEPTION 'Cannot post a reversed journal entry.';
  END IF;

  PERFORM public.assert_period_open(v_entry.organization_id, v_entry.financial_year_id, v_entry.entry_date);

  SELECT COUNT(*), COALESCE(SUM(debit_base), 0), COALESCE(SUM(credit_base), 0)
  INTO v_line_count, v_debit_sum, v_credit_sum
  FROM public.journal_entry_lines
  WHERE journal_entry_id = p_entry_id;

  IF v_line_count < 2 THEN
    RAISE EXCEPTION 'Journal entry must contain at least 2 balanced lines.';
  END IF;

  IF v_debit_sum <= 0 OR v_debit_sum <> v_credit_sum THEN
    RAISE EXCEPTION 'Journal entry is unbalanced: Total Debit (%) != Total Credit (%).', v_debit_sum, v_credit_sum;
  END IF;

  UPDATE public.journal_entries
  SET status = 'posted',
      posted_by = p_actor_id,
      posted_at = now()
  WHERE id = p_entry_id;

  INSERT INTO public.audit_logs (organization_id, actor_id, entity_type, entity_id, action, after_data)
  VALUES (
    v_entry.organization_id,
    p_actor_id,
    'journal_entry',
    p_entry_id,
    'post',
    jsonb_build_object('entry_number', v_entry.entry_number, 'total_debit', v_debit_sum, 'total_credit', v_credit_sum)
  );

  RETURN p_entry_id;
END;
$$;

-- Atomic Journal Reversal RPC
CREATE OR REPLACE FUNCTION public.reverse_journal_entry(
  p_entry_id UUID,
  p_reversal_date DATE,
  p_reason TEXT,
  p_actor_id UUID
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_orig RECORD;
  v_rev_id UUID := gen_random_uuid();
  v_rev_number TEXT;
BEGIN
  SELECT * INTO v_orig
  FROM public.journal_entries
  WHERE id = p_entry_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Journal entry % not found.', p_entry_id;
  END IF;

  IF v_orig.status <> 'posted' THEN
    RAISE EXCEPTION 'Only posted journal entries can be reversed (current status: %).', v_orig.status;
  END IF;

  PERFORM public.assert_period_open(v_orig.organization_id, v_orig.financial_year_id, p_reversal_date);

  v_rev_number := v_orig.entry_number || '-REV';

  INSERT INTO public.journal_entries (
    id, organization_id, financial_year_id, entry_number, entry_date, entry_type,
    status, source_type, source_id, reversal_of_id, currency_code, exchange_rate,
    narration, reference, created_by, posted_by, posted_at
  ) VALUES (
    v_rev_id, v_orig.organization_id, v_orig.financial_year_id, v_rev_number, p_reversal_date, 'reversal',
    'draft', v_orig.source_type, v_orig.source_id, v_orig.id, v_orig.currency_code, v_orig.exchange_rate,
    'Reversal of ' || v_orig.entry_number || ': ' || COALESCE(p_reason, ''), v_orig.reference, p_actor_id, NULL, NULL
  );

  INSERT INTO public.journal_entry_lines (
    organization_id, journal_entry_id, line_number, account_id, party_id,
    description, currency_code, exchange_rate, debit_fc, credit_fc, debit_base, credit_base
  )
  SELECT
    organization_id, v_rev_id, line_number, account_id, party_id,
    'Reversal: ' || COALESCE(description, ''), currency_code, exchange_rate,
    credit_fc, debit_fc, credit_base, debit_base
  FROM public.journal_entry_lines
  WHERE journal_entry_id = p_entry_id;

  PERFORM public.post_journal_entry(v_rev_id, p_actor_id);

  UPDATE public.journal_entries
  SET status = 'reversed',
      reversed_by_id = v_rev_id
  WHERE id = p_entry_id;

  INSERT INTO public.audit_logs (organization_id, actor_id, entity_type, entity_id, action, after_data)
  VALUES (
    v_orig.organization_id,
    p_actor_id,
    'journal_entry',
    p_entry_id,
    'reverse',
    jsonb_build_object('reversal_entry_id', v_rev_id, 'reason', p_reason)
  );

  RETURN v_rev_id;
END;
$$;

-- Atomic Stock Movement RPC with Negative Stock Prevention
CREATE OR REPLACE FUNCTION public.post_stock_movement(
  p_org_id UUID,
  p_movement_date DATE,
  p_product_id UUID,
  p_warehouse_id UUID,
  p_movement_type TEXT,
  p_quantity_delta NUMERIC,
  p_unit_cost NUMERIC,
  p_total_cost NUMERIC,
  p_source_type TEXT,
  p_source_id UUID,
  p_journal_entry_id UUID,
  p_batch_number TEXT,
  p_expiry_date DATE,
  p_notes TEXT,
  p_actor_id UUID
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_allow_negative BOOLEAN;
  v_current_qty NUMERIC(18,4);
  v_movement_id UUID := gen_random_uuid();
BEGIN
  SELECT allow_negative_stock INTO v_allow_negative
  FROM public.application_settings
  WHERE organization_id = p_org_id;

  SELECT COALESCE(SUM(quantity_delta), 0) INTO v_current_qty
  FROM public.stock_movements
  WHERE organization_id = p_org_id
    AND product_id = p_product_id
    AND warehouse_id = p_warehouse_id;

  IF NOT COALESCE(v_allow_negative, false) AND (v_current_qty + p_quantity_delta) < 0 THEN
    RAISE EXCEPTION 'Insufficient stock in warehouse. Available: %, Requested delta: %.', v_current_qty, p_quantity_delta;
  END IF;

  INSERT INTO public.stock_movements (
    id, organization_id, movement_date, product_id, warehouse_id,
    batch_number, expiry_date, movement_type, quantity_delta,
    unit_cost, total_cost, source_type, source_id, journal_entry_id, notes, created_by
  ) VALUES (
    v_movement_id, p_org_id, p_movement_date, p_product_id, p_warehouse_id,
    p_batch_number, p_expiry_date, p_movement_type, p_quantity_delta,
    p_unit_cost, p_total_cost, p_source_type, p_source_id, p_journal_entry_id, p_notes, p_actor_id
  );

  RETURN v_movement_id;
END;
$$;

-- Organization Bootstrap RPC (called on initial setup for NAGATERRA)
CREATE OR REPLACE FUNCTION public.bootstrap_organization(
  p_user_id UUID,
  p_user_email TEXT,
  p_full_name TEXT,
  p_org_name TEXT DEFAULT 'NAGATERRA',
  p_legal_name TEXT DEFAULT 'NAGATERRA GLOBAL TRADE'
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_org_id UUID := gen_random_uuid();
  v_owner_role_id UUID;
  v_fy_id UUID := gen_random_uuid();
  v_wh_id UUID := gen_random_uuid();
BEGIN
  SELECT id INTO v_owner_role_id FROM public.roles WHERE code = 'owner';

  INSERT INTO public.organizations (id, name, legal_name, slug)
  VALUES (v_org_id, p_org_name, p_legal_name, lower(regexp_replace(p_org_name, '[^a-zA-Z0-9]+', '-', 'g')) || '-' || substr(v_org_id::text, 1, 6));

  INSERT INTO public.user_profiles (user_id, organization_id, role_id, full_name, email, is_default)
  VALUES (p_user_id, v_org_id, v_owner_role_id, p_full_name, p_user_email, true);

  INSERT INTO public.company_settings (organization_id, company_name, trade_name, email)
  VALUES (v_org_id, p_org_name, p_legal_name, p_user_email);

  INSERT INTO public.application_settings (organization_id) VALUES (v_org_id);

  -- Current Indian Financial Year (Apr 2026 - Mar 2027)
  INSERT INTO public.financial_years (id, organization_id, code, name, start_date, end_date, is_current)
  VALUES (v_fy_id, v_org_id, 'FY2026-27', 'FY 2026-27 (Apr 2026 - Mar 2027)', '2026-04-01', '2027-03-31', true);

  -- Default Currencies
  INSERT INTO public.currencies (organization_id, code, name, symbol, is_base) VALUES
    (v_org_id, 'INR', 'Indian Rupee', '₹', true),
    (v_org_id, 'USD', 'US Dollar', '$', false),
    (v_org_id, 'EUR', 'Euro', '€', false),
    (v_org_id, 'AED', 'UAE Dirham', 'AED', false),
    (v_org_id, 'GBP', 'British Pound', '£', false);

  -- Default Units
  INSERT INTO public.units (organization_id, code, name, decimal_places) VALUES
    (v_org_id, 'KG', 'Kilogram', 3),
    (v_org_id, 'MT', 'Metric Ton', 3),
    (v_org_id, 'PCS', 'Pieces', 0),
    (v_org_id, 'BOX', 'Box / Carton', 0),
    (v_org_id, 'BAG', 'Sack / Bag', 0),
    (v_org_id, 'LTR', 'Litre', 2);

  -- Default GST Rates
  INSERT INTO public.tax_rates (organization_id, code, name, tax_type, rate_percent, cgst_percent, sgst_percent, igst_percent) VALUES
    (v_org_id, 'GST0', 'GST 0% (Zero-Rated)', 'zero_rated', 0, 0, 0, 0),
    (v_org_id, 'EXEMPT', 'GST Exempt', 'exempt', 0, 0, 0, 0),
    (v_org_id, 'GST5', 'GST 5%', 'gst', 5, 2.5, 2.5, 5),
    (v_org_id, 'GST12', 'GST 12%', 'gst', 12, 6, 6, 12),
    (v_org_id, 'GST18', 'GST 18%', 'gst', 18, 9, 9, 18),
    (v_org_id, 'GST28', 'GST 28%', 'gst', 28, 14, 14, 28);

  -- Default Warehouse
  INSERT INTO public.warehouses (id, organization_id, code, name, is_default)
  VALUES (v_wh_id, v_org_id, 'WH-MAIN', 'Main Export & Domestic Warehouse', true);

  -- Default NAGATERRA Chart of Accounts
  INSERT INTO public.accounts (organization_id, code, name, account_type, category, normal_balance, is_system, is_bank_or_cash, is_control_account) VALUES
    -- Assets (1xxx)
    (v_org_id, '1010', 'Cash on Hand', 'asset', 'Cash', 'debit', true, true, false),
    (v_org_id, '1020', 'Primary Bank Account (INR)', 'asset', 'Bank accounts', 'debit', true, true, false),
    (v_org_id, '1100', 'Accounts Receivable', 'asset', 'Accounts receivable', 'debit', true, false, true),
    (v_org_id, '1200', 'Inventory Asset', 'asset', 'Inventory', 'debit', true, false, true),
    (v_org_id, '1300', 'Input CGST', 'asset', 'Input GST', 'debit', true, false, false),
    (v_org_id, '1301', 'Input SGST', 'asset', 'Input GST', 'debit', true, false, false),
    (v_org_id, '1302', 'Input IGST', 'asset', 'Input GST', 'debit', true, false, false),
    (v_org_id, '1400', 'Advances to Suppliers', 'asset', 'Advances', 'debit', true, false, false),
    (v_org_id, '1500', 'Fixed Assets', 'asset', 'Fixed assets', 'debit', false, false, false),
    (v_org_id, '1600', 'Other Current Assets', 'asset', 'Other current assets', 'debit', false, false, false),
    -- Liabilities (2xxx)
    (v_org_id, '2010', 'Accounts Payable', 'liability', 'Accounts payable', 'credit', true, false, true),
    (v_org_id, '2100', 'Output CGST', 'liability', 'Output GST', 'credit', true, false, false),
    (v_org_id, '2101', 'Output SGST', 'liability', 'Output GST', 'credit', true, false, false),
    (v_org_id, '2102', 'Output IGST', 'liability', 'Output GST', 'credit', true, false, false),
    (v_org_id, '2200', 'Customer Advances', 'liability', 'Other liabilities', 'credit', true, false, false),
    (v_org_id, '2300', 'Customs & Duties Payable', 'liability', 'Duties payable', 'credit', true, false, false),
    (v_org_id, '2350', 'Landed Cost Clearing', 'liability', 'Other liabilities', 'credit', true, false, false),
    (v_org_id, '2400', 'Business Loans', 'liability', 'Loans', 'credit', false, false, false),
    -- Equity (3xxx)
    (v_org_id, '3010', 'Owner Capital', 'equity', 'Owner capital', 'credit', true, false, false),
    (v_org_id, '3020', 'Owner Drawings', 'equity', 'Owner drawings', 'debit', true, false, false),
    (v_org_id, '3030', 'Retained Earnings', 'equity', 'Retained earnings', 'credit', true, false, false),
    -- Income (4xxx)
    (v_org_id, '4010', 'Domestic Sales', 'income', 'Domestic sales', 'credit', true, false, false),
    (v_org_id, '4020', 'Export Sales', 'income', 'Export sales', 'credit', true, false, false),
    (v_org_id, '4100', 'Other Operating Income', 'income', 'Other operating income', 'credit', false, false, false),
    (v_org_id, '4200', 'Realised FX Gain', 'income', 'Non-operating income', 'credit', true, false, false),
    (v_org_id, '4210', 'Unrealised FX Gain', 'income', 'Non-operating income', 'credit', true, false, false),
    -- Expenses (5xxx)
    (v_org_id, '5010', 'Cost of Goods Sold', 'expense', 'Purchases', 'debit', true, false, false),
    (v_org_id, '5020', 'Direct Purchases (Non-Inventory)', 'expense', 'Purchases', 'debit', true, false, false),
    (v_org_id, '5100', 'Freight & Shipping', 'expense', 'Freight', 'debit', false, false, false),
    (v_org_id, '5110', 'Customs Duty Expense', 'expense', 'Customs duty', 'debit', false, false, false),
    (v_org_id, '5120', 'Packaging & Labelling', 'expense', 'Packaging', 'debit', false, false, false),
    (v_org_id, '5130', 'Local Transportation', 'expense', 'Transportation', 'debit', false, false, false),
    (v_org_id, '5140', 'Warehousing & Cold Storage', 'expense', 'Warehousing', 'debit', false, false, false),
    (v_org_id, '5200', 'Marketing & Trade Shows', 'expense', 'Marketing', 'debit', false, false, false),
    (v_org_id, '5210', 'Office & Administrative Expenses', 'expense', 'Office expenses', 'debit', false, false, false),
    (v_org_id, '5220', 'Bank & SWIFT Charges', 'expense', 'Bank charges', 'debit', false, false, false),
    (v_org_id, '5230', 'Professional & CHA Fees', 'expense', 'Professional fees', 'debit', false, false, false),
    (v_org_id, '5300', 'Realised FX Loss', 'expense', 'Other expenses', 'debit', true, false, false),
    (v_org_id, '5310', 'Inventory Shrinkage & Adjustment', 'expense', 'Other expenses', 'debit', true, false, false);

  RETURN v_org_id;
END;
$$;
