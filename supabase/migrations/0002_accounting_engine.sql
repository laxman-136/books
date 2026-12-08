-- ============================================================================
-- 0002_accounting_engine.sql
-- NAGATERRA BOOKS: Double-entry Chart of Accounts, Journal Entries, Immutability
-- ============================================================================

-- Chart of Accounts
CREATE TABLE public.accounts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  code TEXT NOT NULL,
  name TEXT NOT NULL,
  account_type TEXT NOT NULL CHECK (account_type IN ('asset', 'liability', 'equity', 'income', 'expense')),
  category TEXT NOT NULL,
  sub_category TEXT,
  normal_balance TEXT NOT NULL CHECK (normal_balance IN ('debit', 'credit')),
  parent_id UUID REFERENCES public.accounts(id) ON DELETE SET NULL,
  currency_code CHAR(3) NOT NULL DEFAULT 'INR',
  description TEXT,
  is_system BOOLEAN NOT NULL DEFAULT false,
  is_bank_or_cash BOOLEAN NOT NULL DEFAULT false,
  is_control_account BOOLEAN NOT NULL DEFAULT false,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (organization_id, code)
);

CREATE INDEX idx_accounts_org_type ON public.accounts(organization_id, account_type);

CREATE TRIGGER trg_accounts_updated_at
  BEFORE UPDATE ON public.accounts
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Journal Entries (Header)
CREATE TABLE public.journal_entries (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  financial_year_id UUID NOT NULL REFERENCES public.financial_years(id),
  entry_number TEXT NOT NULL,
  entry_date DATE NOT NULL,
  entry_type TEXT NOT NULL DEFAULT 'standard' CHECK (
    entry_type IN (
      'standard', 'opening', 'contra', 'adjustment', 'reversal',
      'closing', 'sales', 'purchase', 'receipt', 'payment',
      'expense', 'landed_cost', 'fx_revaluation', 'stock_adjustment'
    )
  ),
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'reviewed', 'posted', 'reversed')),
  source_type TEXT,
  source_id UUID,
  reversal_of_id UUID REFERENCES public.journal_entries(id),
  reversed_by_id UUID REFERENCES public.journal_entries(id),
  idempotency_key TEXT,
  currency_code CHAR(3) NOT NULL DEFAULT 'INR',
  exchange_rate NUMERIC(18,6) NOT NULL DEFAULT 1.000000 CHECK (exchange_rate > 0),
  narration TEXT NOT NULL DEFAULT '',
  reference TEXT,
  is_cash_flow_relevant BOOLEAN NOT NULL DEFAULT true,
  created_by UUID REFERENCES auth.users(id),
  reviewed_by UUID REFERENCES auth.users(id),
  reviewed_at TIMESTAMPTZ,
  posted_by UUID REFERENCES auth.users(id),
  posted_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (organization_id, entry_number),
  UNIQUE (organization_id, idempotency_key)
);

CREATE INDEX idx_journal_entries_org_date ON public.journal_entries(organization_id, entry_date DESC);
CREATE INDEX idx_journal_entries_status ON public.journal_entries(organization_id, status);
CREATE INDEX idx_journal_entries_source ON public.journal_entries(organization_id, source_type, source_id);

CREATE TRIGGER trg_journal_entries_updated_at
  BEFORE UPDATE ON public.journal_entries
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Journal Entry Lines
CREATE TABLE public.journal_entry_lines (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  journal_entry_id UUID NOT NULL REFERENCES public.journal_entries(id) ON DELETE CASCADE,
  line_number INTEGER NOT NULL,
  account_id UUID NOT NULL REFERENCES public.accounts(id),
  party_id UUID, -- FK added after parties table creation in 0003
  description TEXT,
  currency_code CHAR(3) NOT NULL DEFAULT 'INR',
  exchange_rate NUMERIC(18,6) NOT NULL DEFAULT 1.000000 CHECK (exchange_rate > 0),
  debit_fc NUMERIC(18,4) NOT NULL DEFAULT 0 CHECK (debit_fc >= 0),
  credit_fc NUMERIC(18,4) NOT NULL DEFAULT 0 CHECK (credit_fc >= 0),
  debit_base NUMERIC(18,4) NOT NULL DEFAULT 0 CHECK (debit_base >= 0),
  credit_base NUMERIC(18,4) NOT NULL DEFAULT 0 CHECK (credit_base >= 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (NOT (debit_base > 0 AND credit_base > 0)),
  CHECK (debit_base > 0 OR credit_base > 0),
  UNIQUE (journal_entry_id, line_number)
);

CREATE INDEX idx_jel_org_account ON public.journal_entry_lines(organization_id, account_id);
CREATE INDEX idx_jel_entry_id ON public.journal_entry_lines(journal_entry_id);
CREATE INDEX idx_jel_party_id ON public.journal_entry_lines(organization_id, party_id);

CREATE TRIGGER trg_jel_updated_at
  BEFORE UPDATE ON public.journal_entry_lines
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Guard: Posted or reversed journal entries cannot be mutated or deleted
CREATE OR REPLACE FUNCTION public.guard_posted_journal_entry()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    IF OLD.status IN ('posted', 'reversed') THEN
      RAISE EXCEPTION 'Posted or reversed journal entries cannot be deleted (entry_id=%)', OLD.id;
    END IF;
    RETURN OLD;
  END IF;

  IF TG_OP = 'UPDATE' THEN
    IF OLD.status = 'reversed' THEN
      RAISE EXCEPTION 'Reversed journal entries are immutable (entry_id=%)', OLD.id;
    END IF;
    IF OLD.status = 'posted' THEN
      -- Only allow transitioning from posted -> reversed when setting reversed_by_id
      IF NOT (NEW.status = 'reversed' AND NEW.reversed_by_id IS NOT NULL
              AND NEW.entry_number = OLD.entry_number
              AND NEW.entry_date = OLD.entry_date
              AND NEW.organization_id = OLD.organization_id) THEN
        RAISE EXCEPTION 'Posted journal entries cannot be edited; issue a reversal entry instead (entry_id=%)', OLD.id;
      END IF;
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_guard_posted_journal_entry
  BEFORE UPDATE OR DELETE ON public.journal_entries
  FOR EACH ROW EXECUTE FUNCTION public.guard_posted_journal_entry();

-- Guard: Lines of posted/reversed journal entries cannot be inserted, modified, or deleted
CREATE OR REPLACE FUNCTION public.guard_posted_journal_lines()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
DECLARE
  v_status TEXT;
  v_entry_id UUID;
BEGIN
  v_entry_id := COALESCE(NEW.journal_entry_id, OLD.journal_entry_id);
  SELECT status INTO v_status FROM public.journal_entries WHERE id = v_entry_id;
  IF v_status IN ('posted', 'reversed') THEN
    RAISE EXCEPTION 'Lines of a posted or reversed journal entry cannot be modified (entry_id=%)', v_entry_id;
  END IF;
  RETURN COALESCE(NEW, OLD);
END;
$$;

CREATE TRIGGER trg_guard_posted_journal_lines
  BEFORE INSERT OR UPDATE OR DELETE ON public.journal_entry_lines
  FOR EACH ROW EXECUTE FUNCTION public.guard_posted_journal_lines();
