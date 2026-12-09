"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  ArrowUpRight,
  Banknote,
  BookOpen,
  Globe2,
  Landmark,
  Loader2,
  Package,
  Scale,
  TrendingUp,
} from "lucide-react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { DashboardSummary } from "@/lib/services/erp-data";
import { formatCurrency } from "@/lib/utils/decimal";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Select } from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { MoneyDisplay } from "@/components/shared/money-display";
import { StatusBadge } from "@/components/shared/status-badge";
import { EmptyState } from "@/components/shared/empty-state";

interface DashboardClientProps {
  summary: DashboardSummary;
  fromDate: string;
  toDate: string;
  basis: "accrual" | "cash";
}

function formatAxisInr(val: number): string {
  const abs = Math.abs(val);
  const sign = val < 0 ? "-" : "";
  if (abs >= 10_000_000) return `${sign}₹${(abs / 10_000_000).toFixed(1)}Cr`;
  if (abs >= 100_000) return `${sign}₹${(abs / 100_000).toFixed(1)}L`;
  if (abs >= 1_000) return `${sign}₹${(abs / 1_000).toFixed(0)}k`;
  return `${sign}₹${abs.toFixed(0)}`;
}

function formatMonthShort(ym: string): string {
  const [y, m] = ym.split("-");
  const date = new Date(Number(y), Number(m) - 1, 1);
  if (Number.isNaN(date.getTime())) return ym;
  return date.toLocaleDateString("en-IN", { month: "short", year: "2-digit" });
}

function formatMonthLong(ym: string): string {
  const [y, m] = ym.split("-");
  const date = new Date(Number(y), Number(m) - 1, 1);
  if (Number.isNaN(date.getTime())) return ym;
  return date.toLocaleDateString("en-IN", { month: "long", year: "numeric" });
}

interface TooltipPayloadItem {
  name?: string;
  value?: number;
  color?: string;
}

function FinancialChartTooltip({
  active,
  payload,
  label,
}: {
  active?: boolean;
  payload?: TooltipPayloadItem[];
  label?: string;
}) {
  if (!active || !payload || payload.length === 0) return null;
  return (
    <div className="min-w-[190px] rounded-lg border border-[var(--border-default)] bg-[var(--bg-surface)] p-3 text-xs shadow-lg">
      <div className="mb-2 border-b border-[var(--border-default)] pb-1.5 font-semibold text-[var(--text-primary)]">
        {label ? formatMonthLong(label) : ""}
      </div>
      <div className="space-y-1.5">
        {payload.map((entry) => (
          <div key={entry.name} className="flex items-center justify-between gap-4">
            <span className="flex items-center gap-1.5 text-[var(--text-secondary)]">
              <span
                className="inline-block h-2.5 w-2.5 rounded-full"
                style={{ backgroundColor: entry.color }}
              />
              {entry.name}
            </span>
            <span className="font-mono font-semibold tabular-nums text-[var(--text-primary)]">
              {formatCurrency(entry.value ?? 0, "INR", 2)}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

export function DashboardClient({
  summary,
  fromDate,
  toDate,
  basis,
}: DashboardClientProps) {
  const router = useRouter();
  const [isPending, startTransition] = React.useTransition();
  const [from, setFrom] = React.useState(fromDate);
  const [to, setTo] = React.useState(toDate);
  const [selectedBasis, setSelectedBasis] = React.useState<"accrual" | "cash">(basis);

  const applyFilter = () => {
    const params = new URLSearchParams({
      from,
      to,
      basis: selectedBasis,
    });
    startTransition(() => {
      router.push(`/dashboard?${params.toString()}`);
    });
  };

  const kpiCards = [
    { label: "Total Sales", value: summary.kpis.totalSales, icon: TrendingUp },
    { label: "Total Purchases", value: summary.kpis.totalPurchases, icon: Package },
    { label: "Gross Profit", value: summary.kpis.grossProfit, icon: TrendingUp, colorize: true },
    { label: "Net Profit", value: summary.kpis.netProfit, icon: TrendingUp, colorize: true },
    { label: "Total Expenses", value: summary.kpis.totalExpenses, icon: Banknote },
    { label: "Cash Balance", value: summary.kpis.cashBalance, icon: Banknote },
    { label: "Bank Balance", value: summary.kpis.bankBalance, icon: Landmark },
    { label: "Accounts Receivable", value: summary.kpis.accountsReceivable, icon: ArrowUpRight },
    { label: "Accounts Payable", value: summary.kpis.accountsPayable, icon: ArrowUpRight },
    { label: "Inventory Valuation", value: summary.kpis.inventoryValuation, icon: Package },
    { label: "GST Payable (Output)", value: summary.kpis.gstPayable, icon: Scale },
    { label: "GST Input Credit", value: summary.kpis.gstInputCredit, icon: Scale },
  ];

  return (
    <div className="space-y-6">
      {/* Controls Bar */}
      <Card>
        <CardContent className="grid grid-cols-1 gap-3 pt-5 sm:flex sm:flex-wrap sm:items-end">
          <div className="space-y-1">
            <label className="text-xs font-medium text-[var(--text-secondary)]">Accounting Basis</label>
            <Select
              value={selectedBasis}
              onChange={(e) => setSelectedBasis(e.target.value as "accrual" | "cash")}
              className="w-full sm:w-40"
            >
              <option value="accrual">Accrual Basis</option>
              <option value="cash">Cash Basis</option>
            </Select>
          </div>
          <div className="space-y-1">
            <label className="text-xs font-medium text-[var(--text-secondary)]">From Date</label>
            <Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} className="w-full sm:w-40" />
          </div>
          <div className="space-y-1">
            <label className="text-xs font-medium text-[var(--text-secondary)]">To Date</label>
            <Input type="date" value={to} onChange={(e) => setTo(e.target.value)} className="w-full sm:w-40" />
          </div>
          <Button onClick={applyFilter} disabled={isPending} className="w-full sm:w-auto">
            {isPending ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Updating...
              </>
            ) : (
              "Apply Filters"
            )}
          </Button>
        </CardContent>
      </Card>

      {!summary.isConfigured ? (
        <EmptyState
          icon={BookOpen}
          title="Connect Supabase Database to Activate Live Ledger"
          description="NAGATERRA BOOKS never shows fabricated financial numbers. Configure NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY, and SUPABASE_SERVICE_ROLE_KEY in .env.local and run the SQL migrations in supabase/migrations/."
          action={
            <Button asChild>
              <Link href="/settings">View Setup & Configuration</Link>
            </Button>
          }
        />
      ) : null}

      {/* 12 Financial KPIs */}
      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        {kpiCards.map((kpi) => {
          const Icon = kpi.icon;
          return (
            <Card key={kpi.label}>
              <CardHeader className="flex flex-row items-center justify-between gap-1 p-3.5 pb-1.5 sm:p-5 sm:pb-2">
                <CardDescription className="truncate text-[10px] sm:text-xs font-medium uppercase tracking-wider">
                  {kpi.label}
                </CardDescription>
                <Icon className="h-3.5 w-3.5 shrink-0 text-[var(--brand-gold)] sm:h-4 sm:w-4" />
              </CardHeader>
              <CardContent className="p-3.5 pt-0 sm:p-5 sm:pt-0">
                <MoneyDisplay
                  amount={kpi.value}
                  colorize={kpi.colorize}
                  className="text-sm font-semibold sm:text-xl"
                />
              </CardContent>
            </Card>
          );
        })}
      </div>

      {/* Empty State or Charts */}
      {summary.isConfigured && !summary.hasData ? (
        <EmptyState
          icon={TrendingUp}
          title="No Posted Financial Transactions Yet"
          description="Your ledger is clean and balanced at ₹0.00. Start by entering Opening Balances, adding Parties & Products, or posting your first Sales Invoice or Purchase Bill."
          action={
            <div className="flex flex-wrap gap-2">
              <Button asChild>
                <Link href="/accounting">Open Journal Engine</Link>
              </Button>
              <Button variant="outline" asChild>
                <Link href="/sales">Create Sales Invoice</Link>
              </Button>
            </div>
          }
        />
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle>Sales vs Purchases & Expenses</CardTitle>
              <CardDescription>Monthly performance in INR derived from posted documents</CardDescription>
            </CardHeader>
            <CardContent className="h-64 pt-2 sm:h-76">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={summary.monthlySeries}
                  barGap={8}
                  barCategoryGap="24%"
                  margin={{ top: 8, right: 12, left: 4, bottom: 0 }}
                >
                  <CartesianGrid vertical={false} strokeDasharray="3 3" stroke="var(--border-default)" />
                  <XAxis
                    dataKey="month"
                    tickFormatter={formatMonthShort}
                    tick={{ fill: "var(--text-secondary)", fontSize: 12 }}
                    axisLine={{ stroke: "var(--border-default)" }}
                    tickLine={false}
                  />
                  <YAxis
                    tickFormatter={formatAxisInr}
                    tick={{ fill: "var(--text-secondary)", fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                    width={58}
                  />
                  <Tooltip
                    cursor={{ fill: "var(--bg-subtle)", fillOpacity: 0.45 }}
                    content={<FinancialChartTooltip />}
                  />
                  <Legend
                    iconType="circle"
                    iconSize={8}
                    wrapperStyle={{ fontSize: "12px", paddingTop: "8px" }}
                  />
                  <Bar
                    dataKey="sales"
                    name="Sales"
                    fill="#173D32"
                    maxBarSize={42}
                    radius={[6, 6, 0, 0]}
                  />
                  <Bar
                    dataKey="purchases"
                    name="Purchases"
                    fill="#C6A66B"
                    maxBarSize={42}
                    radius={[6, 6, 0, 0]}
                  />
                  <Bar
                    dataKey="expenses"
                    name="Expenses"
                    fill="#64746F"
                    maxBarSize={42}
                    radius={[6, 6, 0, 0]}
                  />
                </BarChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Profit & Loss Trend</CardTitle>
              <CardDescription>Net operating trend ({summary.basis} view)</CardDescription>
            </CardHeader>
            <CardContent className="h-64 pt-2 sm:h-76">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart
                  data={summary.monthlySeries}
                  margin={{ top: 8, right: 12, left: 4, bottom: 0 }}
                >
                  <defs>
                    <linearGradient id="ngSalesFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#173D32" stopOpacity={0.22} />
                      <stop offset="95%" stopColor="#173D32" stopOpacity={0.0} />
                    </linearGradient>
                    <linearGradient id="ngProfitFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#C6A66B" stopOpacity={0.25} />
                      <stop offset="95%" stopColor="#C6A66B" stopOpacity={0.0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid vertical={false} strokeDasharray="3 3" stroke="var(--border-default)" />
                  <XAxis
                    dataKey="month"
                    tickFormatter={formatMonthShort}
                    tick={{ fill: "var(--text-secondary)", fontSize: 12 }}
                    axisLine={{ stroke: "var(--border-default)" }}
                    tickLine={false}
                  />
                  <YAxis
                    tickFormatter={formatAxisInr}
                    tick={{ fill: "var(--text-secondary)", fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                    width={58}
                  />
                  <ReferenceLine y={0} stroke="var(--border-strong)" strokeDasharray="3 3" />
                  <Tooltip
                    cursor={{ stroke: "var(--border-strong)", strokeDasharray: "4 4" }}
                    content={<FinancialChartTooltip />}
                  />
                  <Legend
                    iconType="circle"
                    iconSize={8}
                    wrapperStyle={{ fontSize: "12px", paddingTop: "8px" }}
                  />
                  <Area
                    type="monotone"
                    dataKey="sales"
                    name="Revenue"
                    stroke="#173D32"
                    strokeWidth={2.5}
                    fill="url(#ngSalesFill)"
                    dot={{ r: 4, fill: "#173D32", strokeWidth: 2, stroke: "#FFFFFF" }}
                    activeDot={{ r: 6 }}
                  />
                  <Area
                    type="monotone"
                    dataKey="profit"
                    name="Net Trend"
                    stroke="#C6A66B"
                    strokeWidth={2.5}
                    fill="url(#ngProfitFill)"
                    dot={{ r: 4, fill: "#C6A66B", strokeWidth: 2, stroke: "#FFFFFF" }}
                    activeDot={{ r: 6 }}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>
        </div>
      )}

      {/* Operational Panels */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 text-[var(--status-warning)]" />
              Overdue Customer Invoices
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-sm">
            {summary.overdueInvoices.length === 0 ? (
              <p className="text-xs text-[var(--text-muted)]">No overdue receivables.</p>
            ) : (
              summary.overdueInvoices.map((inv) => (
                <div key={inv.id} className="flex items-center justify-between gap-3 border-b border-[var(--border-default)] pb-2">
                  <div className="min-w-0">
                    <div className="truncate font-medium">{inv.invoiceNumber}</div>
                    <div className="truncate text-xs text-[var(--text-secondary)]">
                      {inv.partyName} · Due {inv.dueDate}
                    </div>
                  </div>
                  <MoneyDisplay amount={inv.balanceDue} className="shrink-0 text-xs text-[var(--status-danger)]" />
                </div>
              ))
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Package className="h-4 w-4 text-[var(--brand-gold)]" />
              Low-Stock Alerts
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-sm">
            {summary.lowStockProducts.length === 0 ? (
              <p className="text-xs text-[var(--text-muted)]">All tracked SKUs above reorder levels.</p>
            ) : (
              summary.lowStockProducts.map((p) => (
                <div key={p.productId} className="flex items-center justify-between gap-3 border-b border-[var(--border-default)] pb-2">
                  <div className="min-w-0">
                    <div className="truncate font-medium">{p.name}</div>
                    <div className="truncate text-xs text-[var(--text-secondary)]">SKU: {p.sku}</div>
                  </div>
                  <div className="shrink-0 text-right text-xs">
                    <div className="font-semibold text-[var(--status-danger)]">{p.quantityOnHand}</div>
                    <div className="text-[var(--text-muted)]">Min: {p.reorderLevel}</div>
                  </div>
                </div>
              ))
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Globe2 className="h-4 w-4 text-[var(--brand-forest)] dark:text-[var(--brand-gold)]" />
              Active Import & Export Shipments
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-sm">
            {summary.pendingImports.length === 0 && summary.pendingExports.length === 0 ? (
              <p className="text-xs text-[var(--text-muted)]">No open shipments in transit.</p>
            ) : (
              <>
                {summary.pendingImports.map((s) => (
                  <div key={s.id} className="flex items-center justify-between border-b border-[var(--border-default)] pb-2">
                    <div>
                      <div className="font-medium">IMP · {s.shipmentNumber}</div>
                      <div className="text-xs text-[var(--text-muted)]">{s.incoterm} · ETA {s.eta ?? "TBD"}</div>
                    </div>
                    <StatusBadge status={s.status} />
                  </div>
                ))}
                {summary.pendingExports.map((s) => (
                  <div key={s.id} className="flex items-center justify-between border-b border-[var(--border-default)] pb-2">
                    <div>
                      <div className="font-medium">EXP · {s.shipmentNumber}</div>
                      <div className="text-xs text-[var(--text-muted)]">{s.incoterm} · ETA {s.eta ?? "TBD"}</div>
                    </div>
                    <StatusBadge status={s.status} />
                  </div>
                ))}
              </>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Recent Journals & Payables */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Recent Posted Journal Entries</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            {summary.recentJournals.length === 0 ? (
              <p className="text-xs text-[var(--text-muted)]">No posted entries yet.</p>
            ) : (
              summary.recentJournals.map((j) => (
                <div key={j.id} className="flex items-center justify-between gap-3 border-b border-[var(--border-default)] pb-2 text-xs">
                  <div className="min-w-0">
                    <div className="truncate font-medium">{j.entryNumber} · {j.narration}</div>
                    <div className="truncate text-[var(--text-muted)]">{j.entryDate} · {j.entryType}</div>
                  </div>
                  <StatusBadge status={j.status} />
                </div>
              ))
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Outstanding Supplier Bills</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            {summary.outstandingBills.length === 0 ? (
              <p className="text-xs text-[var(--text-muted)]">No unpaid supplier bills.</p>
            ) : (
              summary.outstandingBills.map((b) => (
                <div key={b.id} className="flex items-center justify-between border-b border-[var(--border-default)] pb-2 text-xs">
                  <div>
                    <div className="font-medium">{b.billNumber} · {b.partyName}</div>
                    <div className="text-[var(--text-muted)]">Due {b.dueDate}</div>
                  </div>
                  <MoneyDisplay amount={b.balanceDue} />
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
