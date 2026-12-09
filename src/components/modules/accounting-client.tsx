"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Loader2, Lock, Plus, RotateCcw, Send, Trash2 } from "lucide-react";
import type { AccountRecord, JournalEntryInput } from "@/lib/accounting/types";
import { computeGeneralLedger } from "@/lib/accounting/engine";
import { D, equalsMoney, roundMoney } from "@/lib/utils/decimal";
import { journalEntrySchema } from "@/lib/validators/schemas";
import {
  createAccountAction,
  createAndPostJournalAction,
  lockPeriodAction,
  postDraftJournalAction,
  reversePostedJournalAction,
} from "@/lib/services/accounting-service";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { DataTable, type ColumnDef } from "@/components/shared/data-table";
import { StatusBadge } from "@/components/shared/status-badge";
import { MoneyDisplay } from "@/components/shared/money-display";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";

interface FinancialYearRow {
  id: string;
  code: string;
  name: string;
  start_date: string;
  end_date: string;
  status: string;
  locked_until_date: string | null;
}

interface AuditLogRow {
  id: string;
  entity_type: string;
  action: string;
  created_at: string;
  after_data: Record<string, unknown> | null;
}

interface AccountingClientProps {
  initialTab?: "journals" | "compose" | "ledger" | "coa" | "periods";
  accounts: AccountRecord[];
  journals: JournalEntryInput[];
  financialYears: FinancialYearRow[];
  auditLogs: AuditLogRow[];
}

export function AccountingClient({
  initialTab = "journals",
  accounts,
  journals,
  financialYears,
  auditLogs,
}: AccountingClientProps) {
  const router = useRouter();
  const [activeTab, setActiveTab] = React.useState<
    "journals" | "compose" | "ledger" | "coa" | "periods"
  >(initialTab);
  React.useEffect(() => {
    setActiveTab(initialTab);
  }, [initialTab]);
  const [feedback, setFeedback] = React.useState<{ type: "ok" | "err"; text: string } | null>(null);
  const [busy, setBusy] = React.useState(false);
  const [postingId, setPostingId] = React.useState<string | null>(null);
  const [lockingFyId, setLockingFyId] = React.useState<string | null>(null);

  // Journal Composer State
  const [entryNumber, setEntryNumber] = React.useState(`NG-JE-${Date.now().toString().slice(-5)}`);
  const [entryDate, setEntryDate] = React.useState(new Date().toISOString().slice(0, 10));
  const [entryType, setEntryType] = React.useState<
    "standard" | "opening" | "contra" | "adjustment" | "reversal" | "closing"
  >("standard");
  const [narration, setNarration] = React.useState("");
  const [lines, setLines] = React.useState([
    { accountId: accounts[0]?.id ?? "", description: "", debitBase: "0.00", creditBase: "0.00" },
    { accountId: accounts[1]?.id ?? accounts[0]?.id ?? "", description: "", debitBase: "0.00", creditBase: "0.00" },
  ]);
  const [confirmPostOpen, setConfirmPostOpen] = React.useState(false);
  const [postMode, setPostMode] = React.useState<boolean>(true);

  // Reversal Dialog State
  const [reverseTarget, setReverseTarget] = React.useState<JournalEntryInput | null>(null);
  const [reversalDate, setReversalDate] = React.useState(new Date().toISOString().slice(0, 10));
  const [reversalReason, setReversalReason] = React.useState("");

  // General Ledger Filter State
  const [selectedLedgerAccountId, setSelectedLedgerAccountId] = React.useState(accounts[0]?.id ?? "");

  // New Account Form
  const [accCode, setAccCode] = React.useState("");
  const [accName, setAccName] = React.useState("");
  const [accType, setAccType] = React.useState<"asset" | "liability" | "equity" | "income" | "expense">("expense");
  const [accCategory, setAccCategory] = React.useState("Other expenses");

  // Period Lock
  const [lockUntil, setLockUntil] = React.useState("");

  const totalDebit = lines.reduce((acc, l) => acc.plus(D(l.debitBase)), D(0));
  const totalCredit = lines.reduce((acc, l) => acc.plus(D(l.creditBase)), D(0));
  const isBalanced = totalDebit.gt(0) && equalsMoney(totalDebit, totalCredit, 2);

  const handleSubmitJournal = async () => {
    setBusy(true);
    setFeedback(null);
    const res = await createAndPostJournalAction({
      entryNumber,
      entryDate,
      entryType,
      narration,
      postImmediately: postMode,
      lines,
    });
    setBusy(false);
    setConfirmPostOpen(false);
    if (res.error) {
      setFeedback({ type: "err", text: res.error });
    } else {
      setFeedback({
        type: "ok",
        text: postMode
          ? `Journal ${entryNumber} posted atomically to the general ledger.`
          : `Draft journal ${entryNumber} saved.`,
      });
      setEntryNumber(`NG-JE-${Date.now().toString().slice(-5)}`);
      setNarration("");
      router.refresh();
    }
  };

  const handleReverseConfirm = async () => {
    if (!reverseTarget?.id) return;
    setBusy(true);
    const res = await reversePostedJournalAction(reverseTarget.id, reversalDate, reversalReason);
    setBusy(false);
    setReverseTarget(null);
    if (res.error) setFeedback({ type: "err", text: res.error });
    else {
      setFeedback({ type: "ok", text: `Reversal entry posted for ${reverseTarget.entryNumber}.` });
      router.refresh();
    }
  };

  const handleCreateAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    const normalBalance = accType === "asset" || accType === "expense" ? "debit" : "credit";
    const res = await createAccountAction({
      code: accCode,
      name: accName,
      accountType: accType,
      category: accCategory,
      normalBalance,
    });
    setBusy(false);
    if (res.error) setFeedback({ type: "err", text: res.error });
    else {
      setFeedback({ type: "ok", text: `Account ${accCode} - ${accName} created.` });
      setAccCode("");
      setAccName("");
      router.refresh();
    }
  };

  const selectedAccount = accounts.find((a) => a.id === selectedLedgerAccountId);
  const ledgerView = React.useMemo(() => {
    if (!selectedAccount) return { rows: [], closingBalance: "0.00", balanceSide: "debit" as const };
    return computeGeneralLedger(selectedAccount, journals);
  }, [selectedAccount, journals]);

  const journalColumns: ColumnDef<JournalEntryInput>[] = [
    {
      key: "entryNumber",
      header: "Entry #",
      sortable: true,
      sortValue: (r) => r.entryNumber,
      render: (r) => <span className="font-mono text-xs font-semibold">{r.entryNumber}</span>,
    },
    {
      key: "entryDate",
      header: "Date",
      sortable: true,
      sortValue: (r) => r.entryDate,
      render: (r) => <span className="text-xs">{r.entryDate}</span>,
    },
    {
      key: "entryType",
      header: "Type",
      render: (r) => <span className="text-xs capitalize">{r.entryType.replace(/_/g, " ")}</span>,
    },
    {
      key: "narration",
      header: "Narration",
      render: (r) => <span className="text-xs">{r.narration}</span>,
    },
    {
      key: "amount",
      header: "Total (INR)",
      align: "right",
      render: (r) => {
        const sum = r.lines.reduce((a, l) => a.plus(D(l.debitBase)), D(0));
        return <MoneyDisplay amount={sum} className="text-xs" />;
      },
    },
    {
      key: "status",
      header: "Status",
      render: (r) => <StatusBadge status={r.status} />,
    },
    {
      key: "actions",
      header: "Actions",
      align: "right",
      render: (r) => (
        <div className="flex justify-end gap-1">
          {r.status === "draft" && r.id ? (
            <Button
              size="sm"
              variant="outline"
              disabled={postingId === r.id}
              onClick={async () => {
                setPostingId(r.id!);
                setFeedback(null);
                const res = await postDraftJournalAction(r.id!);
                setPostingId(null);
                if (res.error) setFeedback({ type: "err", text: res.error });
                else {
                  setFeedback({ type: "ok", text: `Journal ${r.entryNumber} posted.` });
                  React.startTransition(() => router.refresh());
                }
              }}
            >
              {postingId === r.id ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" /> Posting...
                </>
              ) : (
                "Post"
              )}
            </Button>
          ) : null}
          {r.status === "posted" && r.id ? (
            <Button
              size="sm"
              variant="ghost"
              title="Issue Reversal Entry"
              onClick={() => setReverseTarget(r)}
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </Button>
          ) : null}
        </div>
      ),
    },
  ];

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

      <Tabs value={activeTab} onValueChange={(v) => setActiveTab(v as typeof activeTab)}>
        <TabsList className="w-full sm:w-auto">
          <TabsTrigger value="journals">Journal Entries</TabsTrigger>
          <TabsTrigger value="compose">New Journal / Opening / Contra</TabsTrigger>
          <TabsTrigger value="ledger">General Ledger</TabsTrigger>
          <TabsTrigger value="coa">Chart of Accounts</TabsTrigger>
          <TabsTrigger value="periods">Periods &amp; Audit Trail</TabsTrigger>
        </TabsList>

        <TabsContent value="journals">
          <DataTable
            data={journals}
            columns={journalColumns}
            getRowKey={(r) => r.id ?? r.entryNumber}
            searchPlaceholder="Search entry #, narration, type..."
            searchFilter={(r, q) =>
              r.entryNumber.toLowerCase().includes(q) ||
              r.narration.toLowerCase().includes(q) ||
              r.entryType.toLowerCase().includes(q)
            }
            emptyMessage="No journal entries found. Create an Opening Balance or Standard Journal."
          />
        </TabsContent>

        <TabsContent value="compose">
          <Card>
            <CardHeader>
              <CardTitle>Double-Entry Journal Composer</CardTitle>
              <CardDescription>
                Every posted entry enforces Total Debit = Total Credit and respects period locks.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4 p-4 pt-0 sm:p-5 sm:pt-0">
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 sm:gap-4">
                <div className="space-y-1">
                  <Label className="text-xs">Entry Number</Label>
                  <Input value={entryNumber} onChange={(e) => setEntryNumber(e.target.value)} />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">Entry Date</Label>
                  <Input type="date" value={entryDate} onChange={(e) => setEntryDate(e.target.value)} />
                </div>
                <div className="col-span-2 space-y-1 sm:col-span-1">
                  <Label className="text-xs">Entry Type</Label>
                  <Select
                    value={entryType}
                    onChange={(e) =>
                      setEntryType(e.target.value as typeof entryType)
                    }
                  >
                    <option value="standard">Standard Journal</option>
                    <option value="opening">Opening Balance</option>
                    <option value="contra">Contra (Cash/Bank)</option>
                    <option value="adjustment">Adjustment</option>
                    <option value="closing">Period Closing</option>
                  </Select>
                </div>
                <div className="col-span-2 space-y-1 sm:col-span-1">
                  <Label className="text-xs">Narration *</Label>
                  <Input
                    required
                    value={narration}
                    onChange={(e) => setNarration(e.target.value)}
                    placeholder="e.g. Opening capital introduced"
                  />
                </div>
              </div>

              <div className="hidden sm:grid sm:grid-cols-12 gap-2 px-2.5 text-[11px] font-medium uppercase tracking-wider text-[var(--text-muted)]">
                <div className="sm:col-span-4">Ledger Account</div>
                <div className="sm:col-span-3">Line Memo (Optional)</div>
                <div className="sm:col-span-2">Debit (INR)</div>
                <div className="sm:col-span-2">Credit (INR)</div>
                <div className="sm:col-span-1" />
              </div>

              <div className="space-y-2">
                {lines.map((line, idx) => (
                  <div key={idx} className="grid grid-cols-2 items-center gap-2 rounded-md border border-[var(--border-default)] p-2.5 sm:grid-cols-12">
                    <div className="col-span-2 sm:col-span-4">
                      <Label className="mb-1 block text-[10px] sm:hidden">Ledger Account</Label>
                      <Select
                        value={line.accountId}
                        onChange={(e) => {
                          const next = [...lines];
                          next[idx]!.accountId = e.target.value;
                          setLines(next);
                        }}
                      >
                        <option value="">Select Account</option>
                        {accounts.map((a) => (
                          <option key={a.id} value={a.id}>
                            {a.code} — {a.name}
                          </option>
                        ))}
                      </Select>
                    </div>
                    <div className="col-span-2 sm:col-span-3">
                      <Label className="mb-1 block text-[10px] sm:hidden">Line Memo</Label>
                      <Input
                        placeholder="Line memo"
                        value={line.description}
                        onChange={(e) => {
                          const next = [...lines];
                          next[idx]!.description = e.target.value;
                          setLines(next);
                        }}
                      />
                    </div>
                    <div className="col-span-1 sm:col-span-2">
                      <Label className="mb-1 block text-[10px] sm:hidden">Debit (INR)</Label>
                      <Input
                        type="number"
                        step="0.01"
                        min="0"
                        placeholder="Debit"
                        value={line.debitBase}
                        onChange={(e) => {
                          const next = [...lines];
                          next[idx]!.debitBase = e.target.value;
                          if (Number(e.target.value) > 0) next[idx]!.creditBase = "0.00";
                          setLines(next);
                        }}
                      />
                    </div>
                    <div className="col-span-1 sm:col-span-2">
                      <Label className="mb-1 block text-[10px] sm:hidden">Credit (INR)</Label>
                      <Input
                        type="number"
                        step="0.01"
                        min="0"
                        placeholder="Credit"
                        value={line.creditBase}
                        onChange={(e) => {
                          const next = [...lines];
                          next[idx]!.creditBase = e.target.value;
                          if (Number(e.target.value) > 0) next[idx]!.debitBase = "0.00";
                          setLines(next);
                        }}
                      />
                    </div>
                    <div className="col-span-2 flex justify-end sm:col-span-1">
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        disabled={lines.length <= 2}
                        onClick={() => setLines(lines.filter((_, i) => i !== idx))}
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  </div>
                ))}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-4 border-t border-[var(--border-default)] pt-4">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() =>
                    setLines([
                      ...lines,
                      { accountId: accounts[0]?.id ?? "", description: "", debitBase: "0.00", creditBase: "0.00" },
                    ])
                  }
                >
                  <Plus className="h-4 w-4" /> Add Line
                </Button>

                <div className="flex flex-wrap items-center gap-6 text-sm">
                  <div>
                    Total Debit: <MoneyDisplay amount={roundMoney(totalDebit, 2).toFixed(2)} />
                  </div>
                  <div>
                    Total Credit: <MoneyDisplay amount={roundMoney(totalCredit, 2).toFixed(2)} />
                  </div>
                  <div className={isBalanced ? "text-[var(--status-success)] font-medium" : "text-[var(--status-danger)] font-medium"}>
                    {isBalanced ? "Balanced" : "Unbalanced"}
                  </div>
                </div>
              </div>

              <div className="flex flex-col gap-2 sm:flex-row sm:justify-end">
                <Button
                  variant="outline"
                  className="w-full sm:w-auto"
                  disabled={busy || !isBalanced}
                  onClick={() => {
                    const check = journalEntrySchema.safeParse({
                      entryNumber,
                      entryDate,
                      entryType,
                      narration,
                      lines,
                    });
                    if (!check.success) {
                      setFeedback({
                        type: "err",
                        text: check.error.issues[0]?.message ?? "Please complete all required fields.",
                      });
                      return;
                    }
                    setFeedback(null);
                    setPostMode(false);
                    setConfirmPostOpen(true);
                  }}
                >
                  Save as Draft
                </Button>
                <Button
                  className="w-full sm:w-auto"
                  disabled={busy || !isBalanced}
                  onClick={() => {
                    const check = journalEntrySchema.safeParse({
                      entryNumber,
                      entryDate,
                      entryType,
                      narration,
                      lines,
                    });
                    if (!check.success) {
                      setFeedback({
                        type: "err",
                        text: check.error.issues[0]?.message ?? "Please complete all required fields.",
                      });
                      return;
                    }
                    setFeedback(null);
                    setPostMode(true);
                    setConfirmPostOpen(true);
                  }}
                >
                  <Send className="h-4 w-4" /> Post to Ledger
                </Button>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="ledger">
          <Card>
            <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <CardTitle>General Ledger</CardTitle>
                <CardDescription>Running debit/credit account ledger derived from posted entries</CardDescription>
              </div>
              <div className="w-full sm:w-80">
                <Select
                  value={selectedLedgerAccountId}
                  onChange={(e) => setSelectedLedgerAccountId(e.target.value)}
                >
                  {accounts.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.code} — {a.name}
                    </option>
                  ))}
                </Select>
              </div>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-md bg-[var(--bg-subtle)] px-3 py-2 text-xs sm:px-4 sm:text-sm">
                <span className="truncate font-medium">Closing Balance ({selectedAccount?.name})</span>
                <div>
                  <MoneyDisplay amount={ledgerView.closingBalance} />{" "}
                  <span className="text-xs uppercase text-[var(--text-secondary)]">
                    {ledgerView.balanceSide === "debit" ? "Dr" : "Cr"}
                  </span>
                </div>
              </div>

              <DataTable
                data={ledgerView.rows}
                getRowKey={(r) => `${r.entryId}-${r.debit}-${r.credit}`}
                columns={[
                  { key: "date", header: "Date", render: (r) => r.entryDate },
                  { key: "entry", header: "Entry #", render: (r) => <span className="font-mono text-xs">{r.entryNumber}</span> },
                  { key: "desc", header: "Particulars", render: (r) => r.description },
                  { key: "debit", header: "Debit", align: "right", render: (r) => <MoneyDisplay amount={r.debit} /> },
                  { key: "credit", header: "Credit", align: "right", render: (r) => <MoneyDisplay amount={r.credit} /> },
                  {
                    key: "bal",
                    header: "Running Balance",
                    align: "right",
                    render: (r) => (
                      <span>
                        <MoneyDisplay amount={r.runningBalance} />{" "}
                        <span className="text-[10px] uppercase text-[var(--text-muted)]">
                          {r.balanceSide === "debit" ? "Dr" : "Cr"}
                        </span>
                      </span>
                    ),
                  },
                ]}
              />
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="coa">
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
            <Card className="lg:col-span-2">
              <CardHeader>
                <CardTitle>Chart of Accounts</CardTitle>
                <CardDescription>Configurable NAGATERRA ledger hierarchy</CardDescription>
              </CardHeader>
              <CardContent>
                <DataTable
                  data={accounts}
                  getRowKey={(a) => a.id}
                  searchPlaceholder="Search account code, name, category..."
                  searchFilter={(a, q) =>
                    a.code.toLowerCase().includes(q) ||
                    a.name.toLowerCase().includes(q) ||
                    a.category.toLowerCase().includes(q)
                  }
                  columns={[
                    { key: "code", header: "Code", sortable: true, sortValue: (a) => a.code, render: (a) => <span className="font-mono text-xs font-semibold">{a.code}</span> },
                    { key: "name", header: "Account Name", sortable: true, sortValue: (a) => a.name, render: (a) => a.name },
                    { key: "type", header: "Type", render: (a) => <span className="capitalize text-xs">{a.accountType}</span> },
                    { key: "cat", header: "Category", render: (a) => <span className="text-xs text-[var(--text-secondary)]">{a.category}</span> },
                    { key: "norm", header: "Normal", render: (a) => <span className="uppercase text-xs">{a.normalBalance}</span> },
                  ]}
                />
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Add Ledger Account</CardTitle>
              </CardHeader>
              <CardContent>
                <form onSubmit={handleCreateAccount} className="space-y-3">
                  <div className="space-y-1">
                    <Label>Account Code</Label>
                    <Input required value={accCode} onChange={(e) => setAccCode(e.target.value)} placeholder="e.g. 5240" />
                  </div>
                  <div className="space-y-1">
                    <Label>Account Name</Label>
                    <Input required value={accName} onChange={(e) => setAccName(e.target.value)} placeholder="e.g. Phytosanitary Inspection Fees" />
                  </div>
                  <div className="space-y-1">
                    <Label>Account Type</Label>
                    <Select value={accType} onChange={(e) => setAccType(e.target.value as typeof accType)}>
                      <option value="asset">Asset</option>
                      <option value="liability">Liability</option>
                      <option value="equity">Equity</option>
                      <option value="income">Income</option>
                      <option value="expense">Expense</option>
                    </Select>
                  </div>
                  <div className="space-y-1">
                    <Label>Category</Label>
                    <Input required value={accCategory} onChange={(e) => setAccCategory(e.target.value)} />
                  </div>
                  <Button type="submit" className="w-full" disabled={busy}>
                    Create Account
                  </Button>
                </form>
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        <TabsContent value="periods">
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle>Financial Years & Period Locking</CardTitle>
                <CardDescription>Prevent backdated postings into closed/locked periods</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                {financialYears.map((fy) => (
                  <div key={fy.id} className="rounded-md border border-[var(--border-default)] p-3 space-y-2">
                    <div className="flex items-center justify-between">
                      <div>
                        <div className="font-medium text-sm">{fy.name}</div>
                        <div className="text-xs text-[var(--text-secondary)]">
                          {fy.start_date} to {fy.end_date} · Locked through: {fy.locked_until_date ?? "None"}
                        </div>
                      </div>
                      <StatusBadge status={fy.status} />
                    </div>
                    <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                      <Input type="date" value={lockUntil} onChange={(e) => setLockUntil(e.target.value)} />
                      <Button
                        size="sm"
                        variant="outline"
                        className="w-full sm:w-auto shrink-0"
                        disabled={!lockUntil || lockingFyId === fy.id}
                        onClick={async () => {
                          setLockingFyId(fy.id);
                          setFeedback(null);
                          const res = await lockPeriodAction(fy.id, lockUntil);
                          setLockingFyId(null);
                          if (res.error) setFeedback({ type: "err", text: res.error });
                          else {
                            setFeedback({ type: "ok", text: `Locked period through ${lockUntil}.` });
                            React.startTransition(() => router.refresh());
                          }
                        }}
                      >
                        {lockingFyId === fy.id ? (
                          <>
                            <Loader2 className="h-3.5 w-3.5 animate-spin" /> Locking...
                          </>
                        ) : (
                          <>
                            <Lock className="h-3.5 w-3.5" /> Lock Until
                          </>
                        )}
                      </Button>
                    </div>
                  </div>
                ))}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Recent Financial Audit Logs</CardTitle>
              </CardHeader>
              <CardContent className="space-y-2 max-h-96 overflow-y-auto">
                {auditLogs.length === 0 ? (
                  <p className="text-xs text-[var(--text-muted)]">No audit events recorded yet.</p>
                ) : (
                  auditLogs.map((log) => (
                    <div key={log.id} className="border-b border-[var(--border-default)] pb-2 text-xs">
                      <div className="font-medium">
                        {log.entity_type} · <span className="uppercase">{log.action}</span>
                      </div>
                      <div className="text-[var(--text-muted)]">{new Date(log.created_at).toLocaleString()}</div>
                    </div>
                  ))
                )}
              </CardContent>
            </Card>
          </div>
        </TabsContent>
      </Tabs>

      <ConfirmDialog
        open={confirmPostOpen}
        onOpenChange={setConfirmPostOpen}
        title={postMode ? "Confirm Posting to General Ledger" : "Save Draft Journal"}
        description={
          postMode
            ? `Once posted, journal ${entryNumber} (${roundMoney(totalDebit, 2).toFixed(2)} INR) becomes immutable and can only be corrected by a reversal entry.`
            : `Save ${entryNumber} as a draft? Draft entries do not affect financial statements until posted.`
        }
        confirmLabel={postMode ? "Post Journal Entry" : "Save Draft"}
        loading={busy}
        onConfirm={handleSubmitJournal}
      />

      <ConfirmDialog
        open={Boolean(reverseTarget)}
        onOpenChange={(open) => !open && setReverseTarget(null)}
        title={`Reverse Posted Entry ${reverseTarget?.entryNumber ?? ""}`}
        description="Creates an equal and opposite posted reversal journal and marks the original entry reversed."
        confirmLabel="Post Reversal Entry"
        destructive
        loading={busy}
        onConfirm={handleReverseConfirm}
      >
        <div className="space-y-3">
          <div className="space-y-1">
            <Label>Reversal Date</Label>
            <Input type="date" value={reversalDate} onChange={(e) => setReversalDate(e.target.value)} />
          </div>
          <div className="space-y-1">
            <Label>Reason for Reversal</Label>
            <Input
              value={reversalReason}
              onChange={(e) => setReversalReason(e.target.value)}
              placeholder="Explain why this entry is being reversed"
            />
          </div>
        </div>
      </ConfirmDialog>
    </div>
  );
}
