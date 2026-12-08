import { PageHeader } from "@/components/shared/page-header";
import { getErpContext } from "@/lib/services/auth-context";
import { fetchOrganizationAccounts } from "@/lib/services/erp-data";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { ExpensesClient, type ExpenseRow } from "@/components/modules/expenses-client";

export default async function ExpensesPage() {
  const ctx = await getErpContext();
  const supabase = await createServerSupabaseClient();

  let expenses: ExpenseRow[] = [];
  let expenseAccounts: Awaited<ReturnType<typeof fetchOrganizationAccounts>> = [];
  let paymentAccounts: Awaited<ReturnType<typeof fetchOrganizationAccounts>> = [];

  if (ctx.organizationId && supabase) {
    const [expRes, accounts] = await Promise.all([
      supabase
        .from("expenses")
        .select("id, expense_number, expense_date, category, payment_status, total_base, status")
        .eq("organization_id", ctx.organizationId)
        .order("expense_date", { ascending: false }),
      fetchOrganizationAccounts(ctx.organizationId),
    ]);

    expenses = (expRes.data ?? []) as ExpenseRow[];
    expenseAccounts = accounts.filter((a) => a.accountType === "expense");
    paymentAccounts = accounts.filter((a) => a.isBankOrCash);
  }

  return (
    <div>
      <PageHeader
        title="Expenses"
        description="Record freight, customs, warehousing, packaging, and office expenses with GST & GL posting."
        breadcrumbs={[{ label: "Dashboard", href: "/dashboard" }, { label: "Expenses" }]}
      />
      <ExpensesClient
        expenses={expenses}
        expenseAccounts={expenseAccounts}
        paymentAccounts={paymentAccounts}
      />
    </div>
  );
}
