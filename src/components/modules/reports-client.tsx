"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Download, Loader2 } from "lucide-react";
import type {
  BalanceSheetReport,
  CashFlowReport,
  ProfitAndLossReport,
  TrialBalanceReport,
} from "@/lib/accounting/types";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { MoneyDisplay } from "@/components/shared/money-display";
import { PrintButton } from "@/components/shared/print-button";
import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableFooter,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

interface ReportsClientProps {
  fromDate: string;
  toDate: string;
  basis: "accrual" | "cash";
  trialBalance: TrialBalanceReport;
  profitAndLoss: ProfitAndLossReport;
  balanceSheet: BalanceSheetReport;
  cashFlow: CashFlowReport;
  arRows: { invoiceNumber: string; partyName: string; currency: string; dueDate: string | null; balanceDue: string }[];
  apRows: { billNumber: string; partyName: string; currency: string; dueDate: string | null; balanceDue: string }[];
  exportProfRows: { shipmentNumber: string; destination: string; revenueBase: string; costsBase: string; margin: string }[];
}

export function ReportsClient({
  fromDate,
  toDate,
  basis,
  trialBalance,
  profitAndLoss,
  balanceSheet,
  cashFlow,
  arRows,
  apRows,
  exportProfRows,
}: ReportsClientProps) {
  const router = useRouter();
  const [isPending, startTransition] = React.useTransition();
  const [from, setFrom] = React.useState(fromDate);
  const [to, setTo] = React.useState(toDate);
  const [selectedBasis, setSelectedBasis] = React.useState<"accrual" | "cash">(basis);

  const apply = () => {
    startTransition(() => {
      router.push(`/reports?from=${from}&to=${to}&basis=${selectedBasis}`);
    });
  };

  return (
    <div className="space-y-6">
      <Card className="no-print">
        <CardContent className="flex flex-col gap-3 pt-5 lg:flex-row lg:items-end lg:justify-between">
          <div className="grid grid-cols-1 gap-3 sm:flex sm:flex-wrap sm:items-end">
            <div className="space-y-1">
              <label className="text-xs font-medium text-[var(--text-secondary)]">From</label>
              <Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} className="w-full sm:w-40" />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-medium text-[var(--text-secondary)]">To / As Of</label>
              <Input type="date" value={to} onChange={(e) => setTo(e.target.value)} className="w-full sm:w-40" />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-medium text-[var(--text-secondary)]">P&L Basis</label>
              <Select value={selectedBasis} onChange={(e) => setSelectedBasis(e.target.value as "accrual" | "cash")} className="w-full sm:w-36">
                <option value="accrual">Accrual</option>
                <option value="cash">Cash</option>
              </Select>
            </div>
            <Button onClick={apply} disabled={isPending} className="w-full sm:w-auto">
              {isPending ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Refreshing...
                </>
              ) : (
                "Refresh Reports"
              )}
            </Button>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" size="sm" asChild>
              <a href={`/api/exports/trial-balance?format=csv&asOfDate=${to}`}>
                <Download className="h-4 w-4" /> Trial Balance CSV
              </a>
            </Button>
            <Button variant="outline" size="sm" asChild>
              <a href={`/api/exports/trial-balance?format=xlsx&asOfDate=${to}`}>
                <Download className="h-4 w-4" /> Trial Balance Excel
              </a>
            </Button>
            <PrintButton label="Print / PDF" />
          </div>
        </CardContent>
      </Card>

      <Tabs defaultValue="tb">
        <TabsList className="w-full sm:w-auto no-print">
          <TabsTrigger value="tb">Trial Balance</TabsTrigger>
          <TabsTrigger value="pl">Profit & Loss</TabsTrigger>
          <TabsTrigger value="bs">Balance Sheet</TabsTrigger>
          <TabsTrigger value="cf">Cash Flow</TabsTrigger>
          <TabsTrigger value="arap">AR / AP Aging</TabsTrigger>
          <TabsTrigger value="trade">Trade Profitability</TabsTrigger>
        </TabsList>

        <TabsContent value="tb">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between">
              <div>
                <CardTitle>Trial Balance (As of {to})</CardTitle>
                <CardDescription>Derived strictly from posted journal entries</CardDescription>
              </div>
              <Badge variant={trialBalance.isBalanced ? "success" : "danger"}>
                {trialBalance.isBalanced ? "Balanced" : "Out of Balance"}
              </Badge>
            </CardHeader>
            <CardContent>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Code</TableHead>
                    <TableHead>Account</TableHead>
                    <TableHead>Type</TableHead>
                    <TableHead className="text-right">Debit (INR)</TableHead>
                    <TableHead className="text-right">Credit (INR)</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {trialBalance.rows.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={5} className="text-center text-xs text-[var(--text-muted)] py-8">
                        No posted journal entries up to {to}.
                      </TableCell>
                    </TableRow>
                  ) : (
                    trialBalance.rows.map((r) => (
                      <TableRow key={r.accountId}>
                        <TableCell className="font-mono text-xs">{r.code}</TableCell>
                        <TableCell>{r.name}</TableCell>
                        <TableCell className="capitalize text-xs">{r.accountType}</TableCell>
                        <TableCell className="text-right"><MoneyDisplay amount={r.debitTotal} /></TableCell>
                        <TableCell className="text-right"><MoneyDisplay amount={r.creditTotal} /></TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
                <TableFooter>
                  <TableRow>
                    <TableCell colSpan={3}>Total</TableCell>
                    <TableCell className="text-right"><MoneyDisplay amount={trialBalance.totalDebits} /></TableCell>
                    <TableCell className="text-right"><MoneyDisplay amount={trialBalance.totalCredits} /></TableCell>
                  </TableRow>
                </TableFooter>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="pl">
          <Card>
            <CardHeader>
              <CardTitle>Profit & Loss Account ({profitAndLoss.basis.toUpperCase()} Basis)</CardTitle>
              <CardDescription>{profitAndLoss.fromDate} to {profitAndLoss.toDate}</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <Table>
                <TableBody>
                  <TableRow className="bg-[var(--bg-subtle)] font-semibold">
                    <TableCell>Operating & Other Income</TableCell>
                    <TableCell className="text-right"><MoneyDisplay amount={profitAndLoss.totalIncome} /></TableCell>
                  </TableRow>
                  {profitAndLoss.incomeLines.map((l) => (
                    <TableRow key={l.accountId}>
                      <TableCell className="pl-6">{l.code !== "-" ? `${l.code} — ` : ""}{l.name}</TableCell>
                      <TableCell className="text-right"><MoneyDisplay amount={l.amount} /></TableCell>
                    </TableRow>
                  ))}
                  <TableRow className="bg-[var(--bg-subtle)] font-semibold">
                    <TableCell>Less: Cost of Goods Sold / Purchases</TableCell>
                    <TableCell className="text-right"><MoneyDisplay amount={profitAndLoss.totalCogs} /></TableCell>
                  </TableRow>
                  {profitAndLoss.cogsLines.map((l) => (
                    <TableRow key={l.accountId}>
                      <TableCell className="pl-6">{l.code !== "-" ? `${l.code} — ` : ""}{l.name}</TableCell>
                      <TableCell className="text-right"><MoneyDisplay amount={l.amount} /></TableCell>
                    </TableRow>
                  ))}
                  <TableRow className="font-semibold">
                    <TableCell>Gross Profit</TableCell>
                    <TableCell className="text-right"><MoneyDisplay amount={profitAndLoss.grossProfit} colorize /></TableCell>
                  </TableRow>
                  <TableRow className="bg-[var(--bg-subtle)] font-semibold">
                    <TableCell>Less: Operating Expenses</TableCell>
                    <TableCell className="text-right"><MoneyDisplay amount={profitAndLoss.totalExpenses} /></TableCell>
                  </TableRow>
                  {profitAndLoss.expenseLines.map((l) => (
                    <TableRow key={l.accountId}>
                      <TableCell className="pl-6">{l.code !== "-" ? `${l.code} — ` : ""}{l.name}</TableCell>
                      <TableCell className="text-right"><MoneyDisplay amount={l.amount} /></TableCell>
                    </TableRow>
                  ))}
                </TableBody>
                <TableFooter>
                  <TableRow>
                    <TableCell>Net Profit / (Loss)</TableCell>
                    <TableCell className="text-right"><MoneyDisplay amount={profitAndLoss.netProfit} colorize /></TableCell>
                  </TableRow>
                </TableFooter>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="bs">
          <Card>
            <CardHeader className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <CardTitle>Balance Sheet (As of {balanceSheet.asOfDate})</CardTitle>
                <CardDescription>Assets = Liabilities + Equity (including Current Year Profit)</CardDescription>
              </div>
              <Badge variant={balanceSheet.isBalanced ? "success" : "danger"} className="w-fit">
                {balanceSheet.isBalanced ? "Equation Balanced" : "Check Equation"}
              </Badge>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Assets</TableHead>
                    <TableHead className="text-right">INR</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {balanceSheet.assets.map((a) => (
                    <TableRow key={a.accountId}>
                      <TableCell>{a.code} — {a.name}</TableCell>
                      <TableCell className="text-right"><MoneyDisplay amount={a.amount} /></TableCell>
                    </TableRow>
                  ))}
                </TableBody>
                <TableFooter>
                  <TableRow>
                    <TableCell>Total Assets</TableCell>
                    <TableCell className="text-right"><MoneyDisplay amount={balanceSheet.totalAssets} /></TableCell>
                  </TableRow>
                </TableFooter>
              </Table>

              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Liabilities & Equity</TableHead>
                    <TableHead className="text-right">INR</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {balanceSheet.liabilities.map((l) => (
                    <TableRow key={l.accountId}>
                      <TableCell>{l.code} — {l.name}</TableCell>
                      <TableCell className="text-right"><MoneyDisplay amount={l.amount} /></TableCell>
                    </TableRow>
                  ))}
                  {balanceSheet.equity.map((e) => (
                    <TableRow key={e.accountId}>
                      <TableCell>{e.code} — {e.name}</TableCell>
                      <TableCell className="text-right"><MoneyDisplay amount={e.amount} /></TableCell>
                    </TableRow>
                  ))}
                  <TableRow>
                    <TableCell>Current Year Surplus / (Deficit)</TableCell>
                    <TableCell className="text-right"><MoneyDisplay amount={balanceSheet.currentYearProfit} /></TableCell>
                  </TableRow>
                </TableBody>
                <TableFooter>
                  <TableRow>
                    <TableCell>Total Liabilities & Equity</TableCell>
                    <TableCell className="text-right"><MoneyDisplay amount={balanceSheet.totalLiabilitiesAndEquity} /></TableCell>
                  </TableRow>
                </TableFooter>
              </Table>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="cf">
          <Card>
            <CardHeader>
              <CardTitle>Cash Flow Statement</CardTitle>
              <CardDescription>{cashFlow.fromDate} to {cashFlow.toDate}</CardDescription>
            </CardHeader>
            <CardContent>
              <Table>
                <TableBody>
                  <TableRow>
                    <TableCell>Opening Cash & Bank Balance</TableCell>
                    <TableCell className="text-right"><MoneyDisplay amount={cashFlow.openingCashBalance} /></TableCell>
                  </TableRow>
                  <TableRow>
                    <TableCell>Operating Cash Inflows</TableCell>
                    <TableCell className="text-right"><MoneyDisplay amount={cashFlow.operatingInflows} /></TableCell>
                  </TableRow>
                  <TableRow>
                    <TableCell>Operating Cash Outflows</TableCell>
                    <TableCell className="text-right"><MoneyDisplay amount={cashFlow.operatingOutflows} /></TableCell>
                  </TableRow>
                  <TableRow className="font-medium">
                    <TableCell>Net Cash from Operating Activities</TableCell>
                    <TableCell className="text-right"><MoneyDisplay amount={cashFlow.netOperatingCashFlow} colorize /></TableCell>
                  </TableRow>
                  <TableRow>
                    <TableCell>Net Cash from Investing Activities</TableCell>
                    <TableCell className="text-right"><MoneyDisplay amount={cashFlow.investingCashFlow} colorize /></TableCell>
                  </TableRow>
                  <TableRow>
                    <TableCell>Net Cash from Financing Activities</TableCell>
                    <TableCell className="text-right"><MoneyDisplay amount={cashFlow.financingCashFlow} colorize /></TableCell>
                  </TableRow>
                </TableBody>
                <TableFooter>
                  <TableRow>
                    <TableCell>Closing Cash & Bank Balance</TableCell>
                    <TableCell className="text-right"><MoneyDisplay amount={cashFlow.closingCashBalance} /></TableCell>
                  </TableRow>
                </TableFooter>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="arap">
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <Card>
            <CardHeader><CardTitle>Accounts Receivable (Open Invoices)</CardTitle></CardHeader>
            <CardContent>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Invoice #</TableHead>
                    <TableHead>Customer</TableHead>
                    <TableHead>Due</TableHead>
                    <TableHead className="text-right">Balance (INR)</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {arRows.length === 0 ? (
                    <TableRow><TableCell colSpan={4} className="text-center text-xs text-[var(--text-muted)]">No open receivables.</TableCell></TableRow>
                  ) : (
                    arRows.map((r) => (
                      <TableRow key={r.invoiceNumber}>
                        <TableCell className="font-mono text-xs">{r.invoiceNumber}</TableCell>
                        <TableCell>{r.partyName}</TableCell>
                        <TableCell className="text-xs">{r.dueDate || "-"}</TableCell>
                        <TableCell className="text-right"><MoneyDisplay amount={r.balanceDue} /></TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </CardContent>
          </Card>

          <Card>
            <CardHeader><CardTitle>Accounts Payable (Open Bills)</CardTitle></CardHeader>
            <CardContent>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Bill #</TableHead>
                    <TableHead>Supplier</TableHead>
                    <TableHead>Due</TableHead>
                    <TableHead className="text-right">Balance (INR)</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {apRows.length === 0 ? (
                    <TableRow><TableCell colSpan={4} className="text-center text-xs text-[var(--text-muted)]">No open payables.</TableCell></TableRow>
                  ) : (
                    apRows.map((r) => (
                      <TableRow key={r.billNumber}>
                        <TableCell className="font-mono text-xs">{r.billNumber}</TableCell>
                        <TableCell>{r.partyName}</TableCell>
                        <TableCell className="text-xs">{r.dueDate || "-"}</TableCell>
                        <TableCell className="text-right"><MoneyDisplay amount={r.balanceDue} /></TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
          </div>
        </TabsContent>

        <TabsContent value="trade">
          <Card>
            <CardHeader>
              <CardTitle>Export Shipment Profitability Summary</CardTitle>
            </CardHeader>
            <CardContent>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Shipment #</TableHead>
                    <TableHead>Destination</TableHead>
                    <TableHead className="text-right">Revenue (INR)</TableHead>
                    <TableHead className="text-right">Logistics Costs</TableHead>
                    <TableHead className="text-right">Net Margin (INR)</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {exportProfRows.length === 0 ? (
                    <TableRow><TableCell colSpan={5} className="text-center text-xs text-[var(--text-muted)]">No export shipments recorded.</TableCell></TableRow>
                  ) : (
                    exportProfRows.map((r) => (
                      <TableRow key={r.shipmentNumber}>
                        <TableCell className="font-mono text-xs">{r.shipmentNumber}</TableCell>
                        <TableCell>{r.destination}</TableCell>
                        <TableCell className="text-right"><MoneyDisplay amount={r.revenueBase} /></TableCell>
                        <TableCell className="text-right"><MoneyDisplay amount={r.costsBase} /></TableCell>
                        <TableCell className="text-right"><MoneyDisplay amount={r.margin} colorize /></TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
