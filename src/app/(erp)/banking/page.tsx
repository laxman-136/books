import { PageHeader } from "@/components/shared/page-header";
import { getErpContext } from "@/lib/services/auth-context";
import { fetchOrganizationAccounts } from "@/lib/services/erp-data";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import {
  BankingClient,
  type BankAccountRow,
  type StatementLineRow,
} from "@/components/modules/banking-client";

export default async function BankingPage() {
  const ctx = await getErpContext();
  const supabase = await createServerSupabaseClient();

  let bankAccounts: BankAccountRow[] = [];
  let statementLines: StatementLineRow[] = [];
  let ledgerCashBankAccounts: Awaited<ReturnType<typeof fetchOrganizationAccounts>> = [];

  if (ctx.organizationId && supabase) {
    const [bRes, sRes, accs] = await Promise.all([
      supabase
        .from("bank_accounts")
        .select("id, account_name, bank_name, account_number_masked, account_kind, currency_code")
        .eq("organization_id", ctx.organizationId),
      supabase
        .from("bank_statement_lines")
        .select("id, txn_date, description, reference_no, debit_amount, credit_amount, match_status")
        .eq("organization_id", ctx.organizationId)
        .order("txn_date", { ascending: false })
        .limit(100),
      fetchOrganizationAccounts(ctx.organizationId),
    ]);

    bankAccounts = (bRes.data ?? []) as BankAccountRow[];
    statementLines = (sRes.data ?? []) as StatementLineRow[];
    ledgerCashBankAccounts = accs.filter((a) => a.isBankOrCash);
  }

  return (
    <div>
      <PageHeader
        title="Banking & Reconciliation"
        description="Multiple bank/EEFC/cash accounts, statement CSV imports, duplicate detection, and reconciliation."
        breadcrumbs={[{ label: "Dashboard", href: "/dashboard" }, { label: "Banking" }]}
      />
      <BankingClient
        bankAccounts={bankAccounts}
        statementLines={statementLines}
        ledgerCashBankAccounts={ledgerCashBankAccounts}
      />
    </div>
  );
}
