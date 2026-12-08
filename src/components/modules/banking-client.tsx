"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import type { AccountRecord } from "@/lib/accounting/types";
import {
  createBankAccountAction,
  importBankStatementCsvAction,
} from "@/lib/services/trade-banking-service";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { DataTable } from "@/components/shared/data-table";
import { MoneyDisplay } from "@/components/shared/money-display";
import { StatusBadge } from "@/components/shared/status-badge";

export interface BankAccountRow {
  id: string;
  account_name: string;
  bank_name: string | null;
  account_number_masked: string | null;
  account_kind: string;
  currency_code: string;
}

export interface StatementLineRow {
  id: string;
  txn_date: string;
  description: string;
  reference_no: string | null;
  debit_amount: string;
  credit_amount: string;
  match_status: string;
}

export function BankingClient({
  bankAccounts,
  statementLines,
  ledgerCashBankAccounts,
}: {
  bankAccounts: BankAccountRow[];
  statementLines: StatementLineRow[];
  ledgerCashBankAccounts: AccountRecord[];
}) {
  const router = useRouter();
  const [busy, setBusy] = React.useState(false);
  const [feedback, setFeedback] = React.useState<{ type: "ok" | "err"; text: string } | null>(null);

  const [acctForm, setAcctForm] = React.useState({
    accountName: "",
    bankName: "",
    accountNumberMasked: "",
    ifscCode: "",
    accountKind: "bank" as "bank" | "cash" | "ee_fc" | "od_cc",
    currencyCode: "INR",
    linkedLedgerAccountId: ledgerCashBankAccounts[0]?.id ?? "",
  });

  const [csvForm, setCsvForm] = React.useState({
    bankAccountId: bankAccounts[0]?.id ?? "",
    statementStartDate: "2026-04-01",
    statementEndDate: "2026-04-30",
    closingBalance: "0",
    csvText: "Date,Description,Ref,Debit,Credit,Balance\n",
    dateColumn: "Date",
    descriptionColumn: "Description",
    referenceColumn: "Ref",
    debitColumn: "Debit",
    creditColumn: "Credit",
    balanceColumn: "Balance",
  });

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

      <Tabs defaultValue="accounts">
        <TabsList>
          <TabsTrigger value="accounts">Bank & Cash Accounts</TabsTrigger>
          <TabsTrigger value="reconcile">Statement Import & Reconciliation</TabsTrigger>
        </TabsList>

        <TabsContent value="accounts" className="grid gap-6 lg:grid-cols-3">
          <Card className="lg:col-span-2">
            <CardHeader>
              <CardTitle>Configured Bank & EEFC Accounts</CardTitle>
            </CardHeader>
            <CardContent>
              <DataTable
                data={bankAccounts}
                getRowKey={(b) => b.id}
                emptyMessage="No bank accounts registered yet. Link a Chart of Accounts bank/cash ledger."
                columns={[
                  { key: "name", header: "Account Title", render: (b) => b.account_name },
                  { key: "bank", header: "Bank", render: (b) => b.bank_name || "-" },
                  { key: "num", header: "Account #", render: (b) => <span className="font-mono text-xs">{b.account_number_masked || "-"}</span> },
                  { key: "kind", header: "Kind", render: (b) => <span className="uppercase text-xs">{b.account_kind}</span> },
                  { key: "cur", header: "Currency", render: (b) => b.currency_code },
                ]}
              />
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Add Bank / Cash Account</CardTitle>
            </CardHeader>
            <CardContent>
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  setBusy(true);
                  const res = await createBankAccountAction(acctForm);
                  setBusy(false);
                  if (res.error) setFeedback({ type: "err", text: res.error });
                  else {
                    setFeedback({ type: "ok", text: "Bank account registered." });
                    router.refresh();
                  }
                }}
                className="space-y-3"
              >
                <div className="space-y-1">
                  <Label>Account Name</Label>
                  <Input required value={acctForm.accountName} onChange={(e) => setAcctForm({ ...acctForm, accountName: e.target.value })} placeholder="HDFC Current INR" />
                </div>
                <div className="space-y-1">
                  <Label>Bank Name</Label>
                  <Input required value={acctForm.bankName} onChange={(e) => setAcctForm({ ...acctForm, bankName: e.target.value })} placeholder="HDFC Bank" />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div className="space-y-1">
                    <Label>Masked A/C #</Label>
                    <Input value={acctForm.accountNumberMasked} onChange={(e) => setAcctForm({ ...acctForm, accountNumberMasked: e.target.value })} placeholder="XXXX-4821" />
                  </div>
                  <div className="space-y-1">
                    <Label>IFSC (11 chars)</Label>
                    <Input
                      maxLength={11}
                      placeholder="HDFC0001234"
                      value={acctForm.ifscCode}
                      onChange={(e) =>
                        setAcctForm({
                          ...acctForm,
                          ifscCode: e.target.value.toUpperCase().replace(/[^0-9A-Z]/g, ""),
                        })
                      }
                    />
                  </div>
                </div>
                <div className="space-y-1">
                  <Label>Linked GL Account</Label>
                  <Select value={acctForm.linkedLedgerAccountId} onChange={(e) => setAcctForm({ ...acctForm, linkedLedgerAccountId: e.target.value })}>
                    {ledgerCashBankAccounts.map((a) => (
                      <option key={a.id} value={a.id}>{a.code} — {a.name}</option>
                    ))}
                  </Select>
                </div>
                <Button type="submit" className="w-full" disabled={busy || ledgerCashBankAccounts.length === 0}>
                  Save Bank Account
                </Button>
              </form>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="reconcile" className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>Import Bank Statement CSV</CardTitle>
              <CardDescription>
                Statement lines are staged for matching and duplicate detection without mutating posted accounting records
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  setBusy(true);
                  const res = await importBankStatementCsvAction({
                    bankAccountId: csvForm.bankAccountId,
                    statementStartDate: csvForm.statementStartDate,
                    statementEndDate: csvForm.statementEndDate,
                    closingBalance: csvForm.closingBalance,
                    csvText: csvForm.csvText,
                    mapping: {
                      dateColumn: csvForm.dateColumn,
                      descriptionColumn: csvForm.descriptionColumn,
                      referenceColumn: csvForm.referenceColumn,
                      debitColumn: csvForm.debitColumn,
                      creditColumn: csvForm.creditColumn,
                      balanceColumn: csvForm.balanceColumn,
                    },
                  });
                  setBusy(false);
                  if (res.error) setFeedback({ type: "err", text: res.error });
                  else {
                    setFeedback({ type: "ok", text: `Imported ${res.count} statement lines.` });
                    router.refresh();
                  }
                }}
                className="space-y-3"
              >
                <div className="grid gap-3 sm:grid-cols-4">
                  <div className="space-y-1">
                    <Label>Bank Account</Label>
                    <Select required value={csvForm.bankAccountId} onChange={(e) => setCsvForm({ ...csvForm, bankAccountId: e.target.value })}>
                      <option value="">Select Account</option>
                      {bankAccounts.map((b) => (
                        <option key={b.id} value={b.id}>{b.account_name}</option>
                      ))}
                    </Select>
                  </div>
                  <div className="space-y-1">
                    <Label>Start Date</Label>
                    <Input type="date" value={csvForm.statementStartDate} onChange={(e) => setCsvForm({ ...csvForm, statementStartDate: e.target.value })} />
                  </div>
                  <div className="space-y-1">
                    <Label>End Date</Label>
                    <Input type="date" value={csvForm.statementEndDate} onChange={(e) => setCsvForm({ ...csvForm, statementEndDate: e.target.value })} />
                  </div>
                  <div className="space-y-1">
                    <Label>Closing Statement Balance</Label>
                    <Input type="number" step="0.01" value={csvForm.closingBalance} onChange={(e) => setCsvForm({ ...csvForm, closingBalance: e.target.value })} />
                  </div>
                </div>
                <div className="space-y-1">
                  <Label>Paste CSV Contents (or upload via Documents)</Label>
                  <Textarea rows={4} value={csvForm.csvText} onChange={(e) => setCsvForm({ ...csvForm, csvText: e.target.value })} />
                </div>
                <Button type="submit" disabled={busy || !csvForm.bankAccountId}>Import Statement Lines</Button>
              </form>
            </CardContent>
          </Card>

          <DataTable
            data={statementLines}
            getRowKey={(s) => s.id}
            searchPlaceholder="Search statement description, reference..."
            searchFilter={(s, q) =>
              s.description.toLowerCase().includes(q) ||
              (s.reference_no ?? "").toLowerCase().includes(q)
            }
            columns={[
              { key: "date", header: "Date", render: (s) => s.txn_date },
              { key: "desc", header: "Description", render: (s) => s.description },
              { key: "ref", header: "Ref", render: (s) => s.reference_no || "-" },
              { key: "deb", header: "Debit", align: "right", render: (s) => <MoneyDisplay amount={s.debit_amount} /> },
              { key: "cred", header: "Credit", align: "right", render: (s) => <MoneyDisplay amount={s.credit_amount} /> },
              { key: "st", header: "Match", render: (s) => <StatusBadge status={s.match_status} /> },
            ]}
          />
        </TabsContent>
      </Tabs>
    </div>
  );
}
