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
  Package,
  Scale,
  TrendingUp,
} from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { DashboardSummary } from "@/lib/services/erp-data";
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

export function DashboardClient({
  summary,
  fromDate,
  toDate,
  basis,
}: DashboardClientProps) {
  const router = useRouter();
  const [from, setFrom] = React.useState(fromDate);
  const [to, setTo] = React.useState(toDate);
  const [selectedBasis, setSelectedBasis] = React.useState<"accrual" | "cash">(basis);

  const applyFilter = () => {
    const params = new URLSearchParams({
      from,
      to,
      basis: selectedBasis,
    });
    router.push(`/dashboard?${params.toString()}`);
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
        <CardContent className="flex flex-wrap items-end gap-3 pt-5">
          <div className="space-y-1">
            <label className="text-xs font-medium text-[var(--text-secondary)]">Accounting Basis</label>
            <Select
              value={selectedBasis}
              onChange={(e) => setSelectedBasis(e.target.value as "accrual" | "cash")}
              className="w-40"
            >
              <option value="accrual">Accrual Basis</option>
              <option value="cash">Cash Basis</option>
            </Select>
          </div>
          <div className="space-y-1">
            <label className="text-xs font-medium text-[var(--text-secondary)]">From Date</label>
            <Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} className="w-40" />
          </div>
          <div className="space-y-1">
            <label className="text-xs font-medium text-[var(--text-secondary)]">To Date</label>
            <Input type="date" value={to} onChange={(e) => setTo(e.target.value)} className="w-40" />
          </div>
          <Button onClick={applyFilter}>Apply Filters</Button>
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
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {kpiCards.map((kpi) => {
          const Icon = kpi.icon;
          return (
            <Card key={kpi.label}>
              <CardHeader className="flex flex-row items-center justify-between pb-2">
                <CardDescription className="text-xs font-medium uppercase tracking-wider">
                  {kpi.label}
                </CardDescription>
                <Icon className="h-4 w-4 text-[var(--brand-gold)]" />
              </CardHeader>
              <CardContent>
                <MoneyDisplay
                  amount={kpi.value}
                  colorize={kpi.colorize}
                  className="text-xl font-semibold"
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
        <div className="grid gap-6 lg:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle>Sales vs Purchases & Expenses</CardTitle>
              <CardDescription>Monthly performance in INR derived from posted documents</CardDescription>
            </CardHeader>
            <CardContent className="h-72">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={summary.monthlySeries}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border-default)" />
                  <XAxis dataKey="month" fontSize={12} />
                  <YAxis fontSize={12} />
                  <Tooltip />
                  <Legend />
                  <Bar dataKey="sales" name="Sales" fill="#173D32" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="purchases" name="Purchases" fill="#C6A66B" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="expenses" name="Expenses" fill="#52615C" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Profit & Loss Trend</CardTitle>
              <CardDescription>Net operating trend ({summary.basis} view)</CardDescription>
            </CardHeader>
            <CardContent className="h-72">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={summary.monthlySeries}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border-default)" />
                  <XAxis dataKey="month" fontSize={12} />
                  <YAxis fontSize={12} />
                  <Tooltip />
                  <Legend />
                  <Line type="monotone" dataKey="sales" name="Revenue" stroke="#173D32" strokeWidth={2} />
                  <Line type="monotone" dataKey="profit" name="Net Trend" stroke="#C6A66B" strokeWidth={2} />
                </LineChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>
        </div>
      )}

      {/* Operational Panels */}
      <div className="grid gap-6 lg:grid-cols-3">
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
                <div key={inv.id} className="flex items-center justify-between border-b border-[var(--border-default)] pb-2">
                  <div>
                    <div className="font-medium">{inv.invoiceNumber}</div>
                    <div className="text-xs text-[var(--text-secondary)]">
                      {inv.partyName} · Due {inv.dueDate}
                    </div>
                  </div>
                  <MoneyDisplay amount={inv.balanceDue} className="text-xs text-[var(--status-danger)]" />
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
                <div key={p.productId} className="flex items-center justify-between border-b border-[var(--border-default)] pb-2">
                  <div>
                    <div className="font-medium">{p.name}</div>
                    <div className="text-xs text-[var(--text-secondary)]">SKU: {p.sku}</div>
                  </div>
                  <div className="text-right text-xs">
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
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Recent Posted Journal Entries</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            {summary.recentJournals.length === 0 ? (
              <p className="text-xs text-[var(--text-muted)]">No posted entries yet.</p>
            ) : (
              summary.recentJournals.map((j) => (
                <div key={j.id} className="flex items-center justify-between border-b border-[var(--border-default)] pb-2 text-xs">
                  <div>
                    <div className="font-medium">{j.entryNumber} · {j.narration}</div>
                    <div className="text-[var(--text-muted)]">{j.entryDate} · {j.entryType}</div>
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
