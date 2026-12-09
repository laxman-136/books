import { PageHeader } from "@/components/shared/page-header";
import { getErpContext } from "@/lib/services/auth-context";
import {
  fetchOrganizationAccounts,
  fetchPostedJournalsWithLines,
} from "@/lib/services/erp-data";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { AccountingClient } from "@/components/modules/accounting-client";

export default async function AccountingPage({
  searchParams,
}: {
  searchParams?: Promise<{ tab?: string }>;
}) {
  const sp = searchParams ? await searchParams : {};
  const initialTab =
    sp.tab === "compose" || sp.tab === "ledger" || sp.tab === "coa" || sp.tab === "periods"
      ? sp.tab
      : "journals";
  const ctx = await getErpContext();
  const supabase = await createServerSupabaseClient();

  let accounts: Awaited<ReturnType<typeof fetchOrganizationAccounts>> = [];
  let journals: Awaited<ReturnType<typeof fetchPostedJournalsWithLines>> = [];
  let financialYears: {
    id: string;
    code: string;
    name: string;
    start_date: string;
    end_date: string;
    status: string;
    locked_until_date: string | null;
  }[] = [];
  let auditLogs: {
    id: string;
    entity_type: string;
    action: string;
    created_at: string;
    after_data: Record<string, unknown> | null;
  }[] = [];

  if (ctx.organizationId && supabase) {
    const [acc, allJe, fys, logs] = await Promise.all([
      fetchOrganizationAccounts(ctx.organizationId),
      supabase
        .from("journal_entries")
        .select(
          "id, entry_number, entry_date, entry_type, status, currency_code, exchange_rate, narration, journal_entry_lines(account_id, party_id, description, debit_base, credit_base)"
        )
        .eq("organization_id", ctx.organizationId)
        .order("entry_date", { ascending: false }),
      supabase
        .from("financial_years")
        .select("id, code, name, start_date, end_date, status, locked_until_date")
        .eq("organization_id", ctx.organizationId)
        .order("start_date", { ascending: false }),
      supabase
        .from("audit_logs")
        .select("id, entity_type, action, created_at, after_data")
        .eq("organization_id", ctx.organizationId)
        .order("created_at", { ascending: false })
        .limit(30),
    ]);

    accounts = acc;
    journals = (allJe.data ?? []).map((je) => ({
      id: je.id,
      entryNumber: je.entry_number,
      entryDate: je.entry_date,
      entryType: je.entry_type,
      status: je.status,
      currencyCode: je.currency_code,
      exchangeRate: String(je.exchange_rate ?? "1"),
      narration: je.narration,
      lines: (je.journal_entry_lines ?? []).map((l) => ({
        accountId: l.account_id,
        partyId: l.party_id,
        description: l.description ?? "",
        debitBase: String(l.debit_base ?? "0"),
        creditBase: String(l.credit_base ?? "0"),
      })),
    }));
    financialYears = fys.data ?? [];
    auditLogs = (logs.data ?? []) as typeof auditLogs;
  }

  return (
    <div>
      <PageHeader
        title="Accounting Engine"
        description="Chart of Accounts, Double-Entry Journals, General Ledger, Period Locking & Audit Trail."
        breadcrumbs={[{ label: "Dashboard", href: "/dashboard" }, { label: "Accounting" }]}
      />
      <AccountingClient
        initialTab={initialTab}
        accounts={accounts}
        journals={journals}
        financialYears={financialYears}
        auditLogs={auditLogs}
      />
    </div>
  );
}
