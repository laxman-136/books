"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Landmark, Loader2, Upload } from "lucide-react";
import type { AccountRecord } from "@/lib/accounting/types";
import { WORLD_CURRENCIES } from "@/lib/constants/currencies";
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
  const [csvBusy, setCsvBusy] = React.useState(false);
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
        <TabsList className="grid w-full grid-cols-2 sm:inline-flex sm:w-auto">
          <TabsTrigger value="accounts">Bank &amp; Cash</TabsTrigger>
          <TabsTrigger value="reconcile">Import &amp; Reconcile</TabsTrigger>
        </TabsList>

        <TabsContent value="accounts">
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-3 lg:gap-6">
            <Card className="lg:col-span-2">
              <CardHeader className="p-4 sm:p-5">
                <CardTitle className="flex items-center gap-2 text-base sm:text-lg">
                  <Landmark className="h-4 w-4 shrink-0 text-[var(--brand-gold)]" />
                  Configured Bank &amp; EEFC Accounts
                </CardTitle>
                <CardDescription>
                  Linked Chart of Accounts ledgers for INR &amp; foreign-currency banking
                </CardDescription>
              </CardHeader>
              <CardContent className="p-4 pt-0 sm:p-5 sm:pt-0">
                <DataTable
                  data={bankAccounts}
                  getRowKey={(b) => b.id}
                  searchPlaceholder="Search account, bank..."
                  searchFilter={(b, q) =>
                    b.account_name.toLowerCase().includes(q) ||
                    (b.bank_name ?? "").toLowerCase().includes(q)
                  }
                  emptyMessage="No bank accounts registered yet. Link a Chart of Accounts bank/cash ledger."
                  columns={[
                    { key: "name", header: "Account Title", render: (b) => <span className="font-medium">{b.account_name}</span> },
                    { key: "bank", header: "Bank", render: (b) => b.bank_name || "-" },
                    { key: "num", header: "Account #", render: (b) => <span className="font-mono text-xs">{b.account_number_masked || "-"}</span> },
                    { key: "kind", header: "Kind", render: (b) => <span className="uppercase text-xs">{b.account_kind}</span> },
                    { key: "cur", header: "Currency", render: (b) => b.currency_code },
                  ]}
                />
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="p-4 sm:p-5">
                <CardTitle className="text-base sm:text-lg">Add Bank / Cash Account</CardTitle>
                <CardDescription>Register bank, cash, EEFC, or OD/CC account</CardDescription>
              </CardHeader>
              <CardContent className="p-4 pt-0 sm:p-5 sm:pt-0">
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    setBusy(true);
                    setFeedback(null);
                    const res = await createBankAccountAction(acctForm);
                    setBusy(false);
                    if (res.error) setFeedback({ type: "err", text: res.error });
                    else {
                      setFeedback({ type: "ok", text: `Account "${acctForm.accountName}" registered.` });
                      setAcctForm((prev) => ({
                        ...prev,
                        accountName: "",
                        bankName: "",
                        accountNumberMasked: "",
                        ifscCode: "",
                      }));
                      React.startTransition(() => router.refresh());
                    }
                  }}
                  className="space-y-3"
                >
                  <div className="space-y-1">
                    <Label className="text-xs">Account Title *</Label>
                    <Input
                      required
                      value={acctForm.accountName}
                      onChange={(e) => setAcctForm({ ...acctForm, accountName: e.target.value })}
                      placeholder="HDFC Current INR"
                    />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs">Bank Name *</Label>
                    <Input
                      required
                      value={acctForm.bankName}
                      onChange={(e) => setAcctForm({ ...acctForm, bankName: e.target.value })}
                      placeholder="HDFC Bank"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-2.5">
                    <div className="space-y-1">
                      <Label className="text-xs">Account Kind</Label>
                      <Select
                        value={acctForm.accountKind}
                        onChange={(e) =>
                          setAcctForm({
                            ...acctForm,
                            accountKind: e.target.value as typeof acctForm.accountKind,
                          })
                        }
                      >
                        <option value="bank">Bank Current</option>
                        <option value="cash">Cash in Hand</option>
                        <option value="ee_fc">EEFC (FX)</option>
                        <option value="od_cc">OD / CC</option>
                      </Select>
                    </div>
                    <div className="space-y-1">
                      <Label className="text-xs">Currency</Label>
                      <Select
                        value={acctForm.currencyCode}
                        onChange={(e) => setAcctForm({ ...acctForm, currencyCode: e.target.value })}
                      >
                        {WORLD_CURRENCIES.map((c) => (
                          <option key={c.code} value={c.code}>
                            {c.code} — {c.name}
                          </option>
                        ))}
                      </Select>
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-2.5">
                    <div className="space-y-1">
                      <Label className="text-xs">Masked A/C #</Label>
                      <Input
                        value={acctForm.accountNumberMasked}
                        onChange={(e) => setAcctForm({ ...acctForm, accountNumberMasked: e.target.value })}
                        placeholder="XXXX-4821"
                      />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-xs">IFSC (11 chars)</Label>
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
                    <Label className="text-xs">Linked GL Account</Label>
                    <Select
                      value={acctForm.linkedLedgerAccountId}
                      onChange={(e) => setAcctForm({ ...acctForm, linkedLedgerAccountId: e.target.value })}
                    >
                      {ledgerCashBankAccounts.map((a) => (
                        <option key={a.id} value={a.id}>{a.code} — {a.name}</option>
                      ))}
                    </Select>
                  </div>
                  <Button type="submit" className="w-full" disabled={busy || ledgerCashBankAccounts.length === 0}>
                    {busy ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        Saving...
                      </>
                    ) : (
                      "Save Bank Account"
                    )}
                  </Button>
                </form>
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        <TabsContent value="reconcile">
          <div className="space-y-5 sm:space-y-6">
            <Card>
              <CardHeader className="p-4 sm:p-5">
                <CardTitle className="flex items-center gap-2 text-base sm:text-lg">
                  <Upload className="h-4 w-4 shrink-0 text-[var(--brand-gold)]" />
                  Import Bank Statement CSV
                </CardTitle>
                <CardDescription>
                  Statement lines are staged for matching and duplicate detection without mutating posted accounting records
                </CardDescription>
              </CardHeader>
              <CardContent className="p-4 pt-0 sm:p-5 sm:pt-0">
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    setCsvBusy(true);
                    setFeedback(null);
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
                    setCsvBusy(false);
                    if (res.error) setFeedback({ type: "err", text: res.error });
                    else {
                      setFeedback({ type: "ok", text: `Imported ${res.count} statement lines.` });
                      React.startTransition(() => router.refresh());
                    }
                  }}
                  className="space-y-3"
                >
                  <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 sm:gap-3">
                    <div className="col-span-2 space-y-1 sm:col-span-1">
                      <Label className="text-xs">Bank Account</Label>
                      <Select required value={csvForm.bankAccountId} onChange={(e) => setCsvForm({ ...csvForm, bankAccountId: e.target.value })}>
                        <option value="">Select Account</option>
                        {bankAccounts.map((b) => (
                          <option key={b.id} value={b.id}>{b.account_name}</option>
                        ))}
                      </Select>
                    </div>
                    <div className="space-y-1">
                      <Label className="text-xs">Start Date</Label>
                      <Input type="date" value={csvForm.statementStartDate} onChange={(e) => setCsvForm({ ...csvForm, statementStartDate: e.target.value })} />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-xs">End Date</Label>
                      <Input type="date" value={csvForm.statementEndDate} onChange={(e) => setCsvForm({ ...csvForm, statementEndDate: e.target.value })} />
                    </div>
                    <div className="col-span-2 space-y-1 sm:col-span-1">
                      <Label className="text-xs">Closing Balance</Label>
                      <Input
                        type="number"
                        step="0.01"
                        inputMode="decimal"
                        value={csvForm.closingBalance}
                        onChange={(e) => setCsvForm({ ...csvForm, closingBalance: e.target.value })}
                      />
                    </div>
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs">Paste CSV Contents (or upload via Documents)</Label>
                    <Textarea
                      rows={4}
                      className="font-mono text-xs"
                      value={csvForm.csvText}
                      onChange={(e) => setCsvForm({ ...csvForm, csvText: e.target.value })}
                    />
                  </div>
                  <Button type="submit" className="w-full sm:w-auto" disabled={csvBusy || !csvForm.bankAccountId}>
                    {csvBusy ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        Importing...
                      </>
                    ) : (
                      "Import Statement Lines"
                    )}
                  </Button>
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
              emptyMessage="No bank statement lines imported yet."
              columns={[
                { key: "date", header: "Date", render: (s) => s.txn_date },
                { key: "desc", header: "Description", render: (s) => s.description },
                { key: "ref", header: "Ref", render: (s) => s.reference_no || "-" },
                { key: "deb", header: "Debit", align: "right", render: (s) => <MoneyDisplay amount={s.debit_amount} /> },
                { key: "cred", header: "Credit", align: "right", render: (s) => <MoneyDisplay amount={s.credit_amount} /> },
                { key: "st", header: "Match", render: (s) => <StatusBadge status={s.match_status} /> },
              ]}
            />
          </div>
        </TabsContent>
      </Tabs>
    </div>
  );
}
