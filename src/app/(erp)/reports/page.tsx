import { PageHeader } from "@/components/shared/page-header";
import { getErpContext } from "@/lib/services/auth-context";
import {
  fetchOrganizationAccounts,
  fetchPostedJournalsWithLines,
} from "@/lib/services/erp-data";
import {
  computeBalanceSheet,
  computeCashFlowStatement,
  computeProfitAndLoss,
  computeTrialBalance,
} from "@/lib/accounting/engine";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { ReportsClient } from "@/components/modules/reports-client";
import { D, roundMoney } from "@/lib/utils/decimal";

export default async function ReportsPage({
  searchParams,
}: {
  searchParams: Promise<{ from?: string; to?: string; basis?: string }>;
}) {
  const sp = await searchParams;
  const fromDate = sp.from || "2026-04-01";
  const toDate = sp.to || "2027-03-31";
  const basis = sp.basis === "cash" ? "cash" : "accrual";

  const ctx = await getErpContext();
  const supabase = await createServerSupabaseClient();

  let accounts: Awaited<ReturnType<typeof fetchOrganizationAccounts>> = [];
  let journals: Awaited<ReturnType<typeof fetchPostedJournalsWithLines>> = [];
  let arRows: { invoiceNumber: string; partyName: string; currency: string; dueDate: string | null; balanceDue: string }[] = [];
  let apRows: { billNumber: string; partyName: string; currency: string; dueDate: string | null; balanceDue: string }[] = [];
  let exportProfRows: { shipmentNumber: string; destination: string; revenueBase: string; costsBase: string; margin: string }[] = [];
  let cashMovements: { date: string; direction: "inflow" | "outflow"; category: "income" | "cogs" | "expense"; accountId: string; accountName: string; amountBase: string }[] = [];

  if (ctx.organizationId && supabase) {
    const [
      fetchedAccounts,
      fetchedJournals,
      { data: invs },
      { data: bills },
      { data: exps },
      { data: recs },
      { data: pays },
      { data: expenses },
    ] = await Promise.all([
      fetchOrganizationAccounts(ctx.organizationId),
      fetchPostedJournalsWithLines(ctx.organizationId),
      supabase
        .from("sales_invoices")
        .select("invoice_number, currency_code, due_date, total_base, paid_base, parties(name)")
        .eq("organization_id", ctx.organizationId)
        .eq("status", "posted"),
      supabase
        .from("purchase_bills")
        .select("bill_number, currency_code, due_date, total_base, paid_base, parties(name)")
        .eq("organization_id", ctx.organizationId)
        .eq("status", "posted"),
      supabase
        .from("export_shipments")
        .select("shipment_number, destination_country, export_value_base, freight_base, insurance_base, other_export_costs_base")
        .eq("organization_id", ctx.organizationId),
      supabase
        .from("receipts")
        .select("receipt_date, amount_base")
        .eq("organization_id", ctx.organizationId)
        .eq("status", "posted"),
      supabase
        .from("payments")
        .select("payment_date, amount_base")
        .eq("organization_id", ctx.organizationId)
        .eq("status", "posted"),
      supabase
        .from("expenses")
        .select("expense_date, total_base, payment_status")
        .eq("organization_id", ctx.organizationId)
        .eq("status", "posted"),
    ]);

    accounts = fetchedAccounts;
    journals = fetchedJournals;

    arRows = (invs ?? [])
      .filter((i) => D(i.total_base).minus(D(i.paid_base)).gt(0))
      .map((i) => {
        const p = Array.isArray(i.parties) ? i.parties[0] : i.parties;
        return {
          invoiceNumber: i.invoice_number,
          partyName: p?.name ?? "Customer",
          currency: i.currency_code,
          dueDate: i.due_date,
          balanceDue: roundMoney(D(i.total_base).minus(D(i.paid_base)), 2).toFixed(2),
        };
      });

    apRows = (bills ?? [])
      .filter((b) => D(b.total_base).minus(D(b.paid_base)).gt(0))
      .map((b) => {
        const p = Array.isArray(b.parties) ? b.parties[0] : b.parties;
        return {
          billNumber: b.bill_number,
          partyName: p?.name ?? "Supplier",
          currency: b.currency_code,
          dueDate: b.due_date,
          balanceDue: roundMoney(D(b.total_base).minus(D(b.paid_base)), 2).toFixed(2),
        };
      });

    exportProfRows = (exps ?? []).map((e) => {
      const rev = D(e.export_value_base);
      const costs = D(e.freight_base).plus(D(e.insurance_base)).plus(D(e.other_export_costs_base));
      return {
        shipmentNumber: e.shipment_number,
        destination: e.destination_country,
        revenueBase: roundMoney(rev, 2).toFixed(2),
        costsBase: roundMoney(costs, 2).toFixed(2),
        margin: roundMoney(rev.minus(costs), 2).toFixed(2),
      };
    });

    cashMovements = [
      ...(recs ?? []).map((r) => ({
        date: r.receipt_date,
        direction: "inflow" as const,
        category: "income" as const,
        accountId: "receipts",
        accountName: "Customer Receipts",
        amountBase: String(r.amount_base),
      })),
      ...(pays ?? []).map((p) => ({
        date: p.payment_date,
        direction: "outflow" as const,
        category: "cogs" as const,
        accountId: "payments",
        accountName: "Supplier Payments",
        amountBase: String(p.amount_base),
      })),
      ...(expenses ?? [])
        .filter((e) => e.payment_status === "paid")
        .map((e) => ({
          date: e.expense_date,
          direction: "outflow" as const,
          category: "expense" as const,
          accountId: "expenses",
          accountName: "Paid Expenses",
          amountBase: String(e.total_base),
        })),
    ];
  }

  const trialBalance = computeTrialBalance(accounts, journals, toDate);
  const profitAndLoss = computeProfitAndLoss(accounts, journals, {
    fromDate,
    toDate,
    basis,
    cashMovements,
  });
  const balanceSheet = computeBalanceSheet(accounts, journals, toDate);
  const cashFlow = computeCashFlowStatement(accounts, journals, fromDate, toDate);

  return (
    <div>
      <PageHeader
        title="Financial Reports"
        description="Ledger-reconciled Trial Balance, Profit & Loss, Balance Sheet, Cash Flow, AR/AP, and Trade Reports."
        breadcrumbs={[{ label: "Dashboard", href: "/dashboard" }, { label: "Reports" }]}
      />
      <ReportsClient
        fromDate={fromDate}
        toDate={toDate}
        basis={basis}
        trialBalance={trialBalance}
        profitAndLoss={profitAndLoss}
        balanceSheet={balanceSheet}
        cashFlow={cashFlow}
        arRows={arRows}
        apRows={apRows}
        exportProfRows={exportProfRows}
      />
    </div>
  );
}
