"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import type { AccountRecord } from "@/lib/accounting/types";
import { createAndPostExpenseAction } from "@/lib/services/operations-service";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { DataTable } from "@/components/shared/data-table";
import { MoneyDisplay } from "@/components/shared/money-display";
import { StatusBadge } from "@/components/shared/status-badge";

const EXPENSE_CATEGORIES = [
  "Transportation",
  "Freight",
  "Packaging",
  "Office expenses",
  "Marketing",
  "Professional fees",
  "Bank charges",
  "Rent",
  "Salaries",
  "Utilities",
  "Customs charges",
  "Warehousing",
  "Other expenses",
];

export interface ExpenseRow {
  id: string;
  expense_number: string;
  expense_date: string;
  category: string;
  payment_status: string;
  total_base: string;
  status: string;
}

export function ExpensesClient({
  expenses,
  expenseAccounts,
  paymentAccounts,
}: {
  expenses: ExpenseRow[];
  expenseAccounts: AccountRecord[];
  paymentAccounts: AccountRecord[];
}) {
  const router = useRouter();
  const [busy, setBusy] = React.useState(false);
  const [feedback, setFeedback] = React.useState<{ type: "ok" | "err"; text: string } | null>(null);

  const [form, setForm] = React.useState({
    expenseNumber: `NG-EXP-${Date.now().toString().slice(-5)}`,
    expenseDate: new Date().toISOString().slice(0, 10),
    category: "Transportation",
    expenseAccountId: expenseAccounts[0]?.id ?? "",
    paymentAccountId: paymentAccounts[0]?.id ?? "",
    paymentStatus: "paid" as "paid" | "unpaid",
    amountFc: "",
    gstRatePercent: "18",
    notes: "",
  });

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setFeedback(null);
    const res = await createAndPostExpenseAction(form);
    setBusy(false);
    if (res.error) setFeedback({ type: "err", text: res.error });
    else {
      setFeedback({ type: "ok", text: `Expense ${form.expenseNumber} posted to General Ledger.` });
      setForm({ ...form, expenseNumber: `NG-EXP-${Date.now().toString().slice(-5)}`, amountFc: "", notes: "" });
      React.startTransition(() => router.refresh());
    }
  };

  return (
    <div className="space-y-6">
      {feedback ? (
        <div
          className={`rounded-md border px-4 py-2.5 text-sm ${
            feedback.type === "ok"
              ? "border-emerald-600/30 bg-emerald-500/10 text-[var(--status-success)]"
              : "border-red-600/30 bg-red-500/10 text-[var(--status-danger)]"
          }`}
        >
          {feedback.text}
        </div>
      ) : null}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Posted Operational Expenses</CardTitle>
            <CardDescription>Auto-posts Expense + Input GST vs Bank/Cash or Payable</CardDescription>
          </CardHeader>
          <CardContent>
            <DataTable
              data={expenses}
              getRowKey={(e) => e.id}
              searchPlaceholder="Search expense #, category..."
              searchFilter={(e, q) =>
                e.expense_number.toLowerCase().includes(q) ||
                e.category.toLowerCase().includes(q)
              }
              columns={[
                { key: "num", header: "Expense #", render: (e) => <span className="font-mono text-xs">{e.expense_number}</span> },
                { key: "date", header: "Date", render: (e) => e.expense_date },
                { key: "cat", header: "Category", render: (e) => e.category },
                { key: "pay", header: "Payment", render: (e) => <StatusBadge status={e.payment_status} /> },
                { key: "amt", header: "Total (INR)", align: "right", render: (e) => <MoneyDisplay amount={e.total_base} /> },
                { key: "status", header: "GL", render: (e) => <StatusBadge status={e.status} /> },
              ]}
            />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Record Expense</CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleCreate} className="space-y-3">
              <div className="grid grid-cols-2 gap-2">
                <div className="space-y-1">
                  <Label>Expense #</Label>
                  <Input required value={form.expenseNumber} onChange={(e) => setForm({ ...form, expenseNumber: e.target.value })} />
                </div>
                <div className="space-y-1">
                  <Label>Date</Label>
                  <Input type="date" required value={form.expenseDate} onChange={(e) => setForm({ ...form, expenseDate: e.target.value })} />
                </div>
              </div>
              <div className="space-y-1">
                <Label>Category</Label>
                <Select value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}>
                  {EXPENSE_CATEGORIES.map((c) => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </Select>
              </div>
              <div className="space-y-1">
                <Label>Expense Ledger Account</Label>
                <Select value={form.expenseAccountId} onChange={(e) => setForm({ ...form, expenseAccountId: e.target.value })}>
                  {expenseAccounts.map((a) => (
                    <option key={a.id} value={a.id}>{a.code} — {a.name}</option>
                  ))}
                </Select>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div className="space-y-1">
                  <Label className="text-xs">Base Amount (INR)</Label>
                  <Input type="number" step="0.01" inputMode="decimal" required value={form.amountFc} onChange={(e) => setForm({ ...form, amountFc: e.target.value })} />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">GST %</Label>
                  <Select value={form.gstRatePercent} onChange={(e) => setForm({ ...form, gstRatePercent: e.target.value })}>
                    <option value="0">0%</option>
                    <option value="5">5%</option>
                    <option value="12">12%</option>
                    <option value="18">18%</option>
                    <option value="28">28%</option>
                  </Select>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div className="space-y-1">
                  <Label className="text-xs">Status</Label>
                  <Select value={form.paymentStatus} onChange={(e) => setForm({ ...form, paymentStatus: e.target.value as "paid" | "unpaid" })}>
                    <option value="paid">Paid</option>
                    <option value="unpaid">Unpaid (AP)</option>
                  </Select>
                </div>
                {form.paymentStatus === "paid" ? (
                  <div className="space-y-1">
                    <Label className="text-xs">Paid From</Label>
                    <Select value={form.paymentAccountId} onChange={(e) => setForm({ ...form, paymentAccountId: e.target.value })}>
                      {paymentAccounts.map((a) => (
                        <option key={a.id} value={a.id}>{a.code} — {a.name}</option>
                      ))}
                    </Select>
                  </div>
                ) : null}
              </div>
              <Button type="submit" className="w-full" disabled={busy || expenseAccounts.length === 0}>
                {busy ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Posting...
                  </>
                ) : (
                  "Save & Post Expense"
                )}
              </Button>
            </form>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
