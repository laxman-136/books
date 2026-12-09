import "server-only";
import { cache } from "react";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { getErpContext } from "./auth-context";
import {
  computeBalanceSheet,
  computeProfitAndLoss,
} from "@/lib/accounting/engine";
import type { AccountRecord, JournalEntryInput } from "@/lib/accounting/types";
import { D, roundMoney } from "@/lib/utils/decimal";
import Decimal from "decimal.js";

export interface DashboardSummary {
  isConfigured: boolean;
  hasData: boolean;
  basis: "accrual" | "cash";
  kpis: {
    totalSales: string;
    totalPurchases: string;
    grossProfit: string;
    netProfit: string;
    totalExpenses: string;
    cashBalance: string;
    bankBalance: string;
    accountsReceivable: string;
    accountsPayable: string;
    inventoryValuation: string;
    gstPayable: string;
    gstInputCredit: string;
  };
  monthlySeries: { month: string; sales: number; purchases: number; expenses: number; profit: number }[];
  recentJournals: { id: string; entryNumber: string; entryDate: string; entryType: string; narration: string; status: string }[];
  overdueInvoices: { id: string; invoiceNumber: string; partyName: string; dueDate: string; balanceDue: string }[];
  outstandingBills: { id: string; billNumber: string; partyName: string; dueDate: string; balanceDue: string }[];
  lowStockProducts: { productId: string; sku: string; name: string; quantityOnHand: string; reorderLevel: string }[];
  pendingImports: { id: string; shipmentNumber: string; status: string; incoterm: string; eta: string | null }[];
  pendingExports: { id: string; shipmentNumber: string; status: string; incoterm: string; eta: string | null }[];
}

export const fetchOrganizationAccounts = cache(async function fetchOrganizationAccounts(
  organizationId: string
): Promise<AccountRecord[]> {
  const supabase = await createServerSupabaseClient();
  if (!supabase) return [];
  const { data } = await supabase
    .from("accounts")
    .select("id, code, name, account_type, category, normal_balance, is_bank_or_cash, is_active")
    .eq("organization_id", organizationId)
    .order("code");

  return (data ?? []).map((a) => ({
    id: a.id,
    code: a.code,
    name: a.name,
    accountType: a.account_type,
    category: a.category,
    normalBalance: a.normal_balance,
    isBankOrCash: a.is_bank_or_cash,
    isActive: a.is_active,
  }));
});

export const fetchPostedJournalsWithLines = cache(async function fetchPostedJournalsWithLines(
  organizationId: string
): Promise<JournalEntryInput[]> {
  const supabase = await createServerSupabaseClient();
  if (!supabase) return [];
  const { data } = await supabase
    .from("journal_entries")
    .select(
      "id, entry_number, entry_date, entry_type, status, currency_code, exchange_rate, narration, journal_entry_lines(account_id, party_id, description, currency_code, exchange_rate, debit_fc, credit_fc, debit_base, credit_base)"
    )
    .eq("organization_id", organizationId)
    .in("status", ["posted", "reversed"])
    .order("entry_date", { ascending: true });

  return (data ?? []).map((je) => ({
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
      currencyCode: l.currency_code,
      exchangeRate: String(l.exchange_rate ?? "1"),
      debitFc: String(l.debit_fc ?? "0"),
      creditFc: String(l.credit_fc ?? "0"),
      debitBase: String(l.debit_base ?? "0"),
      creditBase: String(l.credit_base ?? "0"),
    })),
  }));
});

export async function getDashboardSummary(options?: {
  fromDate?: string;
  toDate?: string;
  basis?: "accrual" | "cash";
}): Promise<DashboardSummary> {
  const ctx = await getErpContext();
  const empty: DashboardSummary = {
    isConfigured: ctx.isConfigured,
    hasData: false,
    basis: options?.basis ?? ctx.accountingBasis,
    kpis: {
      totalSales: "0.00",
      totalPurchases: "0.00",
      grossProfit: "0.00",
      netProfit: "0.00",
      totalExpenses: "0.00",
      cashBalance: "0.00",
      bankBalance: "0.00",
      accountsReceivable: "0.00",
      accountsPayable: "0.00",
      inventoryValuation: "0.00",
      gstPayable: "0.00",
      gstInputCredit: "0.00",
    },
    monthlySeries: [],
    recentJournals: [],
    overdueInvoices: [],
    outstandingBills: [],
    lowStockProducts: [],
    pendingImports: [],
    pendingExports: [],
  };

  if (!ctx.isConfigured || !ctx.organizationId) {
    return empty;
  }

  const supabase = await createServerSupabaseClient();
  if (!supabase) return empty;

  const orgId = ctx.organizationId;
  const fromDate = options?.fromDate ?? "2026-04-01";
  const toDate = options?.toDate ?? "2027-03-31";
  const basis = options?.basis ?? ctx.accountingBasis;

  const [
    accounts,
    journals,
    { data: invoices },
    { data: bills },
    { data: products },
    { data: stockRows },
    { data: impShipments },
    { data: expShipments },
    { data: receipts },
    { data: payments },
    { data: expenses },
  ] = await Promise.all([
    fetchOrganizationAccounts(orgId),
    fetchPostedJournalsWithLines(orgId),
    supabase
      .from("sales_invoices")
      .select("id, invoice_number, invoice_date, due_date, total_base, paid_base, status, parties(name)")
      .eq("organization_id", orgId)
      .eq("status", "posted")
      .order("invoice_date", { ascending: false }),
    supabase
      .from("purchase_bills")
      .select("id, bill_number, bill_date, due_date, total_base, paid_base, status, parties(name)")
      .eq("organization_id", orgId)
      .eq("status", "posted")
      .order("bill_date", { ascending: false }),
    supabase
      .from("products")
      .select("id, sku, name, reorder_level, track_inventory")
      .eq("organization_id", orgId)
      .eq("is_active", true),
    supabase
      .from("stock_balances")
      .select("product_id, quantity_on_hand, total_value")
      .eq("organization_id", orgId),
    supabase
      .from("import_shipments")
      .select("id, shipment_number, status, incoterm, eta")
      .eq("organization_id", orgId)
      .neq("status", "completed")
      .limit(5),
    supabase
      .from("export_shipments")
      .select("id, shipment_number, status, incoterm, eta")
      .eq("organization_id", orgId)
      .neq("status", "completed")
      .limit(5),
    supabase
      .from("receipts")
      .select("receipt_date, amount_base, status")
      .eq("organization_id", orgId)
      .eq("status", "posted"),
    supabase
      .from("payments")
      .select("payment_date, amount_base, status")
      .eq("organization_id", orgId)
      .eq("status", "posted"),
    supabase
      .from("expenses")
      .select("expense_date, total_base, payment_status, status")
      .eq("organization_id", orgId)
      .eq("status", "posted"),
  ]);

  const cashMovements = [
    ...(receipts ?? []).map((r) => ({
      date: r.receipt_date,
      direction: "inflow" as const,
      category: "income" as const,
      accountId: "receipts",
      accountName: "Customer Receipts",
      amountBase: String(r.amount_base),
    })),
    ...(payments ?? []).map((p) => ({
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

  const pl = computeProfitAndLoss(accounts, journals, {
    fromDate,
    toDate,
    basis,
    cashMovements,
  });
  const bs = computeBalanceSheet(accounts, journals, toDate);

  const byCode = (codes: string[]) => {
    const ids = new Set(accounts.filter((a) => codes.includes(a.code)).map((a) => a.id));
    let sum = new Decimal(0);
    for (const a of bs.assets) if (ids.has(a.accountId)) sum = sum.plus(D(a.amount));
    for (const l of bs.liabilities) if (ids.has(l.accountId)) sum = sum.plus(D(l.amount));
    return roundMoney(sum, 2).toFixed(2);
  };

  const totalPurchases = (bills ?? [])
    .filter((b) => b.bill_date >= fromDate && b.bill_date <= toDate)
    .reduce((acc, b) => acc.plus(D(b.total_base)), new Decimal(0));

  const invValuation = (stockRows ?? []).reduce(
    (acc, r) => acc.plus(D(r.total_value)),
    new Decimal(0)
  );

  // Build monthly series from posted sales, purchases, expenses
  const monthBuckets = new Map<string, { sales: Decimal; purchases: Decimal; expenses: Decimal }>();
  const ensureMonth = (d: string) => {
    const ym = d.slice(0, 7);
    if (!monthBuckets.has(ym)) {
      monthBuckets.set(ym, { sales: new Decimal(0), purchases: new Decimal(0), expenses: new Decimal(0) });
    }
    return monthBuckets.get(ym)!;
  };
  for (const inv of invoices ?? []) {
    if (inv.invoice_date >= fromDate && inv.invoice_date <= toDate) {
      ensureMonth(inv.invoice_date).sales = ensureMonth(inv.invoice_date).sales.plus(D(inv.total_base));
    }
  }
  for (const bill of bills ?? []) {
    if (bill.bill_date >= fromDate && bill.bill_date <= toDate) {
      ensureMonth(bill.bill_date).purchases = ensureMonth(bill.bill_date).purchases.plus(D(bill.total_base));
    }
  }
  for (const exp of expenses ?? []) {
    if (exp.expense_date >= fromDate && exp.expense_date <= toDate) {
      ensureMonth(exp.expense_date).expenses = ensureMonth(exp.expense_date).expenses.plus(D(exp.total_base));
    }
  }

  const monthlySeries = Array.from(monthBuckets.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([month, v]) => ({
      month,
      sales: Number(roundMoney(v.sales, 2).toFixed(2)),
      purchases: Number(roundMoney(v.purchases, 2).toFixed(2)),
      expenses: Number(roundMoney(v.expenses, 2).toFixed(2)),
      profit: Number(roundMoney(v.sales.minus(v.purchases).minus(v.expenses), 2).toFixed(2)),
    }));

  const today = new Date().toISOString().slice(0, 10);
  const overdueInvoices = (invoices ?? [])
    .filter((inv) => {
      const bal = D(inv.total_base).minus(D(inv.paid_base));
      return bal.gt(0) && inv.due_date && inv.due_date < today;
    })
    .slice(0, 5)
    .map((inv) => {
      const party = Array.isArray(inv.parties) ? inv.parties[0] : inv.parties;
      return {
        id: inv.id,
        invoiceNumber: inv.invoice_number,
        partyName: party?.name ?? "Customer",
        dueDate: inv.due_date ?? "",
        balanceDue: roundMoney(D(inv.total_base).minus(D(inv.paid_base)), 2).toFixed(2),
      };
    });

  const outstandingBills = (bills ?? [])
    .filter((b) => D(b.total_base).minus(D(b.paid_base)).gt(0))
    .slice(0, 5)
    .map((b) => {
      const party = Array.isArray(b.parties) ? b.parties[0] : b.parties;
      return {
        id: b.id,
        billNumber: b.bill_number,
        partyName: party?.name ?? "Supplier",
        dueDate: b.due_date ?? b.bill_date,
        balanceDue: roundMoney(D(b.total_base).minus(D(b.paid_base)), 2).toFixed(2),
      };
    });

  const qtyByProduct = new Map<string, Decimal>();
  for (const r of stockRows ?? []) {
    qtyByProduct.set(
      r.product_id,
      (qtyByProduct.get(r.product_id) ?? new Decimal(0)).plus(D(r.quantity_on_hand))
    );
  }
  const lowStockProducts = (products ?? [])
    .filter((p) => p.track_inventory && D(p.reorder_level).gt(0))
    .map((p) => ({
      productId: p.id,
      sku: p.sku,
      name: p.name,
      quantityOnHand: (qtyByProduct.get(p.id) ?? new Decimal(0)).toFixed(2),
      reorderLevel: D(p.reorder_level).toFixed(2),
    }))
    .filter((p) => D(p.quantityOnHand).lte(D(p.reorderLevel)))
    .slice(0, 5);

  const hasData =
    journals.length > 0 || (invoices?.length ?? 0) > 0 || (bills?.length ?? 0) > 0;

  return {
    isConfigured: true,
    hasData,
    basis,
    kpis: {
      totalSales: pl.totalIncome,
      totalPurchases: roundMoney(totalPurchases, 2).toFixed(2),
      grossProfit: pl.grossProfit,
      netProfit: pl.netProfit,
      totalExpenses: pl.totalExpenses,
      cashBalance: byCode(["1010"]),
      bankBalance: byCode(["1020"]),
      accountsReceivable: byCode(["1100"]),
      accountsPayable: byCode(["2010"]),
      inventoryValuation: roundMoney(invValuation, 2).toFixed(2),
      gstPayable: byCode(["2100", "2101", "2102"]),
      gstInputCredit: byCode(["1300", "1301", "1302"]),
    },
    monthlySeries,
    recentJournals: journals
      .slice(-6)
      .reverse()
      .map((j) => ({
        id: j.id ?? j.entryNumber,
        entryNumber: j.entryNumber,
        entryDate: j.entryDate,
        entryType: j.entryType,
        narration: j.narration,
        status: j.status,
      })),
    overdueInvoices,
    outstandingBills,
    lowStockProducts,
    pendingImports: (impShipments ?? []).map((s) => ({
      id: s.id,
      shipmentNumber: s.shipment_number,
      status: s.status,
      incoterm: s.incoterm,
      eta: s.eta,
    })),
    pendingExports: (expShipments ?? []).map((s) => ({
      id: s.id,
      shipmentNumber: s.shipment_number,
      status: s.status,
      incoterm: s.incoterm,
      eta: s.eta,
    })),
  };
}
