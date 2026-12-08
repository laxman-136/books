-- ============================================================================
-- 0003_parties_products_inventory.sql
-- NAGATERRA BOOKS: Parties, Units, Warehouses, Products, Immutable Stock Ledger
-- ============================================================================

-- Parties (Customers, Suppliers, Transporters, Customs Agents)
CREATE TABLE public.parties (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  code TEXT NOT NULL,
  party_type TEXT NOT NULL CHECK (party_type IN ('customer', 'supplier', 'both', 'transporter', 'customs_agent', 'service_provider')),
  name TEXT NOT NULL,
  company_name TEXT,
  contact_person TEXT,
  email TEXT,
  phone TEXT,
  gstin TEXT,
  pan TEXT,
  state_code CHAR(2),
  state_name TEXT,
  country TEXT NOT NULL DEFAULT 'India',
  currency_code CHAR(3) NOT NULL DEFAULT 'INR',
  payment_terms_days INTEGER NOT NULL DEFAULT 30,
  credit_limit NUMERIC(18,4) NOT NULL DEFAULT 0,
  opening_balance NUMERIC(18,4) NOT NULL DEFAULT 0,
  opening_balance_type TEXT NOT NULL DEFAULT 'debit' CHECK (opening_balance_type IN ('debit', 'credit')),
  notes TEXT,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (organization_id, code)
);

CREATE INDEX idx_parties_org_type ON public.parties(organization_id, party_type);

CREATE TRIGGER trg_parties_updated_at
  BEFORE UPDATE ON public.parties
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Add FK from journal_entry_lines.party_id to parties
ALTER TABLE public.journal_entry_lines
  ADD CONSTRAINT fk_jel_party FOREIGN KEY (party_id) REFERENCES public.parties(id) ON DELETE RESTRICT;

-- Party Addresses
CREATE TABLE public.party_addresses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  party_id UUID NOT NULL REFERENCES public.parties(id) ON DELETE CASCADE,
  address_type TEXT NOT NULL DEFAULT 'billing' CHECK (address_type IN ('billing', 'shipping', 'port', 'other')),
  label TEXT,
  line1 TEXT NOT NULL,
  line2 TEXT,
  city TEXT NOT NULL,
  state_name TEXT,
  state_code CHAR(2),
  postal_code TEXT,
  country TEXT NOT NULL DEFAULT 'India',
  is_default BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TRIGGER trg_party_addresses_updated_at
  BEFORE UPDATE ON public.party_addresses
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Tax Rates (GST & Trade)
CREATE TABLE public.tax_rates (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  code TEXT NOT NULL,
  name TEXT NOT NULL,
  tax_type TEXT NOT NULL DEFAULT 'gst' CHECK (tax_type IN ('gst', 'exempt', 'zero_rated', 'nil_rated', 'customs')),
  rate_percent NUMERIC(8,4) NOT NULL DEFAULT 0 CHECK (rate_percent >= 0),
  cgst_percent NUMERIC(8,4) NOT NULL DEFAULT 0,
  sgst_percent NUMERIC(8,4) NOT NULL DEFAULT 0,
  igst_percent NUMERIC(8,4) NOT NULL DEFAULT 0,
  cess_percent NUMERIC(8,4) NOT NULL DEFAULT 0,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (organization_id, code)
);

CREATE TRIGGER trg_tax_rates_updated_at
  BEFORE UPDATE ON public.tax_rates
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Product Categories
CREATE TABLE public.product_categories (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  description TEXT,
  parent_id UUID REFERENCES public.product_categories(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (organization_id, name)
);

CREATE TRIGGER trg_product_categories_updated_at
  BEFORE UPDATE ON public.product_categories
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Units of Measurement
CREATE TABLE public.units (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  code TEXT NOT NULL,
  name TEXT NOT NULL,
  decimal_places SMALLINT NOT NULL DEFAULT 2,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (organization_id, code)
);

CREATE TRIGGER trg_units_updated_at
  BEFORE UPDATE ON public.units
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Warehouses
CREATE TABLE public.warehouses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  code TEXT NOT NULL,
  name TEXT NOT NULL,
  address TEXT,
  city TEXT,
  state_name TEXT,
  country TEXT NOT NULL DEFAULT 'India',
  is_default BOOLEAN NOT NULL DEFAULT false,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (organization_id, code)
);

CREATE TRIGGER trg_warehouses_updated_at
  BEFORE UPDATE ON public.warehouses
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Products
CREATE TABLE public.products (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  sku TEXT NOT NULL,
  name TEXT NOT NULL,
  description TEXT,
  product_type TEXT NOT NULL DEFAULT 'goods' CHECK (product_type IN ('goods', 'service')),
  category_id UUID REFERENCES public.product_categories(id) ON DELETE SET NULL,
  unit_id UUID NOT NULL REFERENCES public.units(id),
  default_tax_rate_id UUID REFERENCES public.tax_rates(id) ON DELETE SET NULL,
  hsn_sac_code TEXT,
  purchase_price NUMERIC(18,4) NOT NULL DEFAULT 0 CHECK (purchase_price >= 0),
  sales_price NUMERIC(18,4) NOT NULL DEFAULT 0 CHECK (sales_price >= 0),
  reorder_level NUMERIC(18,4) NOT NULL DEFAULT 0 CHECK (reorder_level >= 0),
  weight_kg NUMERIC(18,4) DEFAULT 0,
  volume_cbm NUMERIC(18,6) DEFAULT 0,
  track_inventory BOOLEAN NOT NULL DEFAULT true,
  track_batches BOOLEAN NOT NULL DEFAULT false,
  track_expiry BOOLEAN NOT NULL DEFAULT false,
  inventory_account_id UUID REFERENCES public.accounts(id),
  cogs_account_id UUID REFERENCES public.accounts(id),
  sales_account_id UUID REFERENCES public.accounts(id),
  purchase_account_id UUID REFERENCES public.accounts(id),
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (organization_id, sku)
);

CREATE INDEX idx_products_org_sku ON public.products(organization_id, sku);

CREATE TRIGGER trg_products_updated_at
  BEFORE UPDATE ON public.products
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Stock Movements (Immutable Ledger — source of truth for inventory quantity & value)
CREATE TABLE public.stock_movements (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  movement_date DATE NOT NULL,
  product_id UUID NOT NULL REFERENCES public.products(id),
  warehouse_id UUID NOT NULL REFERENCES public.warehouses(id),
  batch_number TEXT,
  expiry_date DATE,
  movement_type TEXT NOT NULL CHECK (
    movement_type IN (
      'opening', 'purchase_in', 'sale_out', 'adjustment_in', 'adjustment_out',
      'transfer_in', 'transfer_out', 'return_in', 'return_out', 'landed_cost_adj'
    )
  ),
  quantity_delta NUMERIC(18,4) NOT NULL,
  unit_cost NUMERIC(18,6) NOT NULL DEFAULT 0,
  total_cost NUMERIC(18,4) NOT NULL DEFAULT 0,
  source_type TEXT NOT NULL,
  source_id UUID,
  journal_entry_id UUID REFERENCES public.journal_entries(id),
  notes TEXT,
  created_by UUID REFERENCES auth.users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_stock_movements_product_wh ON public.stock_movements(organization_id, product_id, warehouse_id, movement_date);

-- Prevent updates or deletes on stock_movements
CREATE OR REPLACE FUNCTION public.guard_immutable_stock_movements()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  RAISE EXCEPTION 'Stock movements are immutable; post a compensating adjustment or reversal instead.';
END;
$$;

CREATE TRIGGER trg_guard_immutable_stock_movements
  BEFORE UPDATE OR DELETE ON public.stock_movements
  FOR EACH ROW EXECUTE FUNCTION public.guard_immutable_stock_movements();

-- Derived Stock Balances View (never manually edited)
CREATE OR REPLACE VIEW public.stock_balances AS
SELECT
  sm.organization_id,
  sm.product_id,
  sm.warehouse_id,
  COALESCE(SUM(sm.quantity_delta), 0)::NUMERIC(18,4) AS quantity_on_hand,
  COALESCE(SUM(sm.total_cost), 0)::NUMERIC(18,4) AS total_value,
  CASE
    WHEN COALESCE(SUM(sm.quantity_delta), 0) > 0
      THEN (COALESCE(SUM(sm.total_cost), 0) / SUM(sm.quantity_delta))::NUMERIC(18,6)
    ELSE 0::NUMERIC(18,6)
  END AS weighted_avg_cost,
  MAX(sm.movement_date) AS last_movement_date
FROM public.stock_movements sm
GROUP BY sm.organization_id, sm.product_id, sm.warehouse_id;
