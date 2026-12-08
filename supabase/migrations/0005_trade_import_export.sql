-- ============================================================================
-- 0005_trade_import_export.sql
-- NAGATERRA BOOKS: Multi-currency, Exchange Rates, Import/Export & Landed Cost
-- ============================================================================

-- Currencies
CREATE TABLE public.currencies (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  code CHAR(3) NOT NULL,
  name TEXT NOT NULL,
  symbol TEXT NOT NULL,
  decimal_places SMALLINT NOT NULL DEFAULT 2,
  is_base BOOLEAN NOT NULL DEFAULT false,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (organization_id, code)
);

CREATE TRIGGER trg_currencies_updated_at
  BEFORE UPDATE ON public.currencies
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Historical Exchange Rates (never overwrite historical transaction rates)
CREATE TABLE public.exchange_rates (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  from_currency CHAR(3) NOT NULL,
  to_currency CHAR(3) NOT NULL DEFAULT 'INR',
  rate NUMERIC(18,6) NOT NULL CHECK (rate > 0),
  effective_date DATE NOT NULL,
  source TEXT NOT NULL DEFAULT 'manual' CHECK (source IN ('manual', 'rbi', 'ecb', 'api')),
  notes TEXT,
  created_by UUID REFERENCES auth.users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (organization_id, from_currency, to_currency, effective_date, source)
);

CREATE INDEX idx_exchange_rates_lookup ON public.exchange_rates(organization_id, from_currency, to_currency, effective_date DESC);

-- Import Shipments
CREATE TABLE public.import_shipments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  financial_year_id UUID NOT NULL REFERENCES public.financial_years(id),
  shipment_number TEXT NOT NULL,
  purchase_order_id UUID REFERENCES public.purchase_orders(id),
  purchase_bill_id UUID REFERENCES public.purchase_bills(id),
  supplier_id UUID NOT NULL REFERENCES public.parties(id),
  supplier_country TEXT NOT NULL,
  incoterm TEXT NOT NULL CHECK (incoterm IN ('EXW', 'FCA', 'FOB', 'CFR', 'CIF', 'CPT', 'CIP', 'DAP', 'DPU', 'DDP')),
  currency_code CHAR(3) NOT NULL DEFAULT 'USD',
  exchange_rate NUMERIC(18,6) NOT NULL DEFAULT 1.000000 CHECK (exchange_rate > 0),
  port_of_loading TEXT,
  port_of_destination TEXT,
  vessel_or_flight TEXT,
  bill_of_lading_no TEXT,
  bill_of_entry_no TEXT,
  etd DATE,
  eta DATE,
  arrival_date DATE,
  status TEXT NOT NULL DEFAULT 'draft' CHECK (
    status IN ('draft', 'confirmed', 'goods_prepared', 'dispatched', 'in_transit', 'customs_clearance', 'delivered', 'completed')
  ),
  allocation_method TEXT NOT NULL DEFAULT 'value' CHECK (allocation_method IN ('quantity', 'value', 'weight', 'volume', 'manual')),
  goods_value_fc NUMERIC(18,4) NOT NULL DEFAULT 0,
  goods_value_base NUMERIC(18,4) NOT NULL DEFAULT 0,
  total_landed_costs_base NUMERIC(18,4) NOT NULL DEFAULT 0,
  landed_cost_posted BOOLEAN NOT NULL DEFAULT false,
  landed_cost_journal_id UUID REFERENCES public.journal_entries(id),
  notes TEXT,
  created_by UUID REFERENCES auth.users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (organization_id, shipment_number)
);

CREATE TRIGGER trg_import_shipments_updated_at
  BEFORE UPDATE ON public.import_shipments
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Export Shipments
CREATE TABLE public.export_shipments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  financial_year_id UUID NOT NULL REFERENCES public.financial_years(id),
  shipment_number TEXT NOT NULL,
  sales_order_id UUID REFERENCES public.sales_orders(id),
  sales_invoice_id UUID REFERENCES public.sales_invoices(id),
  customer_id UUID NOT NULL REFERENCES public.parties(id),
  destination_country TEXT NOT NULL,
  incoterm TEXT NOT NULL CHECK (incoterm IN ('EXW', 'FCA', 'FOB', 'CFR', 'CIF', 'CPT', 'CIP', 'DAP', 'DPU', 'DDP')),
  currency_code CHAR(3) NOT NULL DEFAULT 'USD',
  exchange_rate NUMERIC(18,6) NOT NULL DEFAULT 1.000000 CHECK (exchange_rate > 0),
  port_of_loading TEXT,
  port_of_destination TEXT,
  vessel_or_flight TEXT,
  shipping_bill_no TEXT,
  bill_of_lading_no TEXT,
  packing_list_no TEXT,
  dispatch_date DATE,
  eta DATE,
  status TEXT NOT NULL DEFAULT 'draft' CHECK (
    status IN ('draft', 'confirmed', 'goods_prepared', 'dispatched', 'in_transit', 'customs_clearance', 'delivered', 'completed')
  ),
  payment_status TEXT NOT NULL DEFAULT 'unpaid' CHECK (payment_status IN ('unpaid', 'partial', 'paid')),
  export_value_fc NUMERIC(18,4) NOT NULL DEFAULT 0,
  export_value_base NUMERIC(18,4) NOT NULL DEFAULT 0,
  freight_base NUMERIC(18,4) NOT NULL DEFAULT 0,
  insurance_base NUMERIC(18,4) NOT NULL DEFAULT 0,
  other_export_costs_base NUMERIC(18,4) NOT NULL DEFAULT 0,
  notes TEXT,
  created_by UUID REFERENCES auth.users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (organization_id, shipment_number)
);

CREATE TRIGGER trg_export_shipments_updated_at
  BEFORE UPDATE ON public.export_shipments
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Shipment Costs (for Import Landed Costs & Export Logistics Costs)
CREATE TABLE public.shipment_costs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  import_shipment_id UUID REFERENCES public.import_shipments(id) ON DELETE CASCADE,
  export_shipment_id UUID REFERENCES public.export_shipments(id) ON DELETE CASCADE,
  cost_type TEXT NOT NULL CHECK (
    cost_type IN (
      'international_freight', 'insurance', 'customs_duty', 'clearance_charges',
      'port_charges', 'local_transport', 'handling', 'other'
    )
  ),
  vendor_id UUID REFERENCES public.parties(id),
  account_id UUID REFERENCES public.accounts(id),
  currency_code CHAR(3) NOT NULL DEFAULT 'INR',
  exchange_rate NUMERIC(18,6) NOT NULL DEFAULT 1.000000 CHECK (exchange_rate > 0),
  amount_fc NUMERIC(18,4) NOT NULL CHECK (amount_fc >= 0),
  amount_base NUMERIC(18,4) NOT NULL CHECK (amount_base >= 0),
  is_capitalized_to_inventory BOOLEAN NOT NULL DEFAULT true,
  reference TEXT,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK ((import_shipment_id IS NOT NULL AND export_shipment_id IS NULL)
      OR (export_shipment_id IS NOT NULL AND import_shipment_id IS NULL))
);

-- Landed Cost Allocations (links shipment_costs to purchase_bill_items)
CREATE TABLE public.landed_cost_allocations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  import_shipment_id UUID NOT NULL REFERENCES public.import_shipments(id) ON DELETE CASCADE,
  purchase_bill_item_id UUID NOT NULL REFERENCES public.purchase_bill_items(id) ON DELETE CASCADE,
  product_id UUID NOT NULL REFERENCES public.products(id),
  warehouse_id UUID NOT NULL REFERENCES public.warehouses(id),
  allocation_method TEXT NOT NULL,
  allocation_basis_value NUMERIC(18,6) NOT NULL DEFAULT 0,
  allocation_ratio NUMERIC(18,8) NOT NULL DEFAULT 0,
  allocated_cost_base NUMERIC(18,4) NOT NULL CHECK (allocated_cost_base >= 0),
  stock_movement_id UUID REFERENCES public.stock_movements(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
