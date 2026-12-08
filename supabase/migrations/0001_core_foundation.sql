-- ============================================================================
-- 0001_core_foundation.sql
-- NAGATERRA BOOKS: Core multi-tenant foundation, RBAC, settings, FY, audit
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- Shared updated_at trigger
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

-- Organizations
CREATE TABLE public.organizations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  legal_name TEXT NOT NULL,
  slug TEXT NOT NULL UNIQUE,
  country_code CHAR(2) NOT NULL DEFAULT 'IN',
  base_currency CHAR(3) NOT NULL DEFAULT 'INR',
  website TEXT DEFAULT 'https://www.nagaterraglobaltrade.com',
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TRIGGER trg_organizations_updated_at
  BEFORE UPDATE ON public.organizations
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Roles & Permissions (RBAC)
CREATE TABLE public.roles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  description TEXT,
  is_system BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE public.permissions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code TEXT NOT NULL UNIQUE,
  module TEXT NOT NULL,
  description TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE public.role_permissions (
  role_id UUID NOT NULL REFERENCES public.roles(id) ON DELETE CASCADE,
  permission_id UUID NOT NULL REFERENCES public.permissions(id) ON DELETE CASCADE,
  PRIMARY KEY (role_id, permission_id)
);

-- User profiles linked to auth.users
CREATE TABLE public.user_profiles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  role_id UUID NOT NULL REFERENCES public.roles(id),
  full_name TEXT NOT NULL,
  email TEXT NOT NULL,
  phone TEXT,
  is_default BOOLEAN NOT NULL DEFAULT true,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (user_id, organization_id)
);

CREATE INDEX idx_user_profiles_user_id ON public.user_profiles(user_id);
CREATE INDEX idx_user_profiles_org_id ON public.user_profiles(organization_id);

CREATE TRIGGER trg_user_profiles_updated_at
  BEFORE UPDATE ON public.user_profiles
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Company Settings (1 per organization)
CREATE TABLE public.company_settings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL UNIQUE REFERENCES public.organizations(id) ON DELETE CASCADE,
  company_name TEXT NOT NULL DEFAULT 'NAGATERRA',
  trade_name TEXT DEFAULT 'NAGATERRA GLOBAL TRADE',
  gstin TEXT,
  pan TEXT,
  iec_code TEXT,
  state_code CHAR(2) NOT NULL DEFAULT '27',
  state_name TEXT NOT NULL DEFAULT 'Maharashtra',
  address_line1 TEXT,
  address_line2 TEXT,
  city TEXT,
  postal_code TEXT,
  country TEXT NOT NULL DEFAULT 'India',
  email TEXT,
  phone TEXT,
  website TEXT DEFAULT 'https://www.nagaterraglobaltrade.com',
  logo_object_key TEXT,
  bank_name TEXT,
  bank_account_number TEXT,
  bank_ifsc TEXT,
  bank_swift TEXT,
  invoice_footer TEXT DEFAULT 'Thank you for your business with NAGATERRA.',
  default_currency CHAR(3) NOT NULL DEFAULT 'INR',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TRIGGER trg_company_settings_updated_at
  BEFORE UPDATE ON public.company_settings
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Application Settings (1 per organization)
CREATE TABLE public.application_settings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL UNIQUE REFERENCES public.organizations(id) ON DELETE CASCADE,
  accounting_basis TEXT NOT NULL DEFAULT 'accrual' CHECK (accounting_basis IN ('accrual', 'cash')),
  inventory_costing_method TEXT NOT NULL DEFAULT 'wac' CHECK (inventory_costing_method IN ('wac', 'fifo')),
  allow_negative_stock BOOLEAN NOT NULL DEFAULT false,
  decimal_precision SMALLINT NOT NULL DEFAULT 2 CHECK (decimal_precision BETWEEN 2 AND 4),
  invoice_prefix TEXT NOT NULL DEFAULT 'NG-INV',
  export_invoice_prefix TEXT NOT NULL DEFAULT 'NG-EXP',
  purchase_bill_prefix TEXT NOT NULL DEFAULT 'NG-BILL',
  journal_prefix TEXT NOT NULL DEFAULT 'NG-JE',
  storage_provider TEXT NOT NULL DEFAULT 'supabase' CHECK (storage_provider IN ('supabase', 'r2')),
  theme_preference TEXT NOT NULL DEFAULT 'system' CHECK (theme_preference IN ('light', 'dark', 'system')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TRIGGER trg_application_settings_updated_at
  BEFORE UPDATE ON public.application_settings
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Financial Years
CREATE TABLE public.financial_years (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  code TEXT NOT NULL,
  name TEXT NOT NULL,
  start_date DATE NOT NULL,
  end_date DATE NOT NULL,
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'closed')),
  is_locked BOOLEAN NOT NULL DEFAULT false,
  locked_until_date DATE,
  is_current BOOLEAN NOT NULL DEFAULT false,
  closed_at TIMESTAMPTZ,
  closed_by UUID REFERENCES auth.users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (organization_id, code),
  CHECK (end_date > start_date)
);

CREATE INDEX idx_financial_years_org ON public.financial_years(organization_id);

CREATE TRIGGER trg_financial_years_updated_at
  BEFORE UPDATE ON public.financial_years
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Document Number Sequences (per organization & FY)
CREATE TABLE public.document_sequences (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  financial_year_id UUID REFERENCES public.financial_years(id) ON DELETE CASCADE,
  doc_type TEXT NOT NULL,
  prefix TEXT NOT NULL,
  next_number INTEGER NOT NULL DEFAULT 1,
  padding SMALLINT NOT NULL DEFAULT 4,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (organization_id, financial_year_id, doc_type)
);

CREATE TRIGGER trg_document_sequences_updated_at
  BEFORE UPDATE ON public.document_sequences
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Immutable Audit Logs
CREATE TABLE public.audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  actor_id UUID REFERENCES auth.users(id),
  entity_type TEXT NOT NULL,
  entity_id UUID,
  action TEXT NOT NULL,
  before_data JSONB,
  after_data JSONB,
  metadata JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_audit_logs_org_entity ON public.audit_logs(organization_id, entity_type, entity_id);
CREATE INDEX idx_audit_logs_created_at ON public.audit_logs(organization_id, created_at DESC);

-- Seed system roles
INSERT INTO public.roles (code, name, description, is_system) VALUES
  ('owner', 'Owner / Administrator', 'Full administrative and financial access', true),
  ('accountant', 'Accountant', 'Manage accounting, GST, banking, reports, and approvals', true),
  ('operations', 'Trade & Inventory Operations', 'Manage sales, purchases, inventory, and shipments', true),
  ('viewer', 'Read-Only Viewer', 'Read-only access to dashboards and reports', true)
ON CONFLICT (code) DO NOTHING;

-- Seed core permissions
INSERT INTO public.permissions (code, module, description) VALUES
  ('accounting.read', 'accounting', 'View chart of accounts, journals, and ledgers'),
  ('accounting.write', 'accounting', 'Create draft journals and post/reverse entries'),
  ('accounting.close_period', 'accounting', 'Lock periods and close financial years'),
  ('sales.read', 'sales', 'View sales quotations, orders, invoices'),
  ('sales.write', 'sales', 'Create and post sales documents'),
  ('purchases.read', 'purchases', 'View purchase orders and supplier bills'),
  ('purchases.write', 'purchases', 'Create and post purchase documents'),
  ('inventory.read', 'inventory', 'View stock balances and movements'),
  ('inventory.write', 'inventory', 'Post stock adjustments and transfers'),
  ('trade.read', 'trade', 'View import/export shipments and landed costs'),
  ('trade.write', 'trade', 'Manage shipments and allocate landed costs'),
  ('gst.read', 'gst', 'View GST registers and summaries'),
  ('gst.write', 'gst', 'Configure tax rates and export GST returns'),
  ('banking.read', 'banking', 'View bank accounts and statements'),
  ('banking.write', 'banking', 'Import statements and reconcile transactions'),
  ('documents.read', 'documents', 'View and download documents'),
  ('documents.write', 'documents', 'Upload and manage documents'),
  ('settings.manage', 'settings', 'Manage company, users, and accounting settings')
ON CONFLICT (code) DO NOTHING;

-- Assign all permissions to owner
INSERT INTO public.role_permissions (role_id, permission_id)
SELECT r.id, p.id FROM public.roles r CROSS JOIN public.permissions p WHERE r.code = 'owner'
ON CONFLICT DO NOTHING;
