"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Loader2, Plus, Printer, ReceiptText, RefreshCw, Trash2 } from "lucide-react";
import { computeGstLine } from "@/lib/gst/engine";
import { INDIAN_STATES } from "@/lib/constants/india";
import { WORLD_CURRENCIES } from "@/lib/constants/currencies";
import { fetchFxRateToInr } from "@/lib/utils/fx-client";
import {
  createSalesInvoiceAction,
  postSalesInvoiceAction,
  recordCustomerReceiptAction,
} from "@/lib/services/operations-service";
import type { AccountRecord } from "@/lib/accounting/types";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { DataTable } from "@/components/shared/data-table";
import { MoneyDisplay } from "@/components/shared/money-display";
import { StatusBadge } from "@/components/shared/status-badge";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";

export interface SalesInvoiceRow {
  id: string;
  invoice_number: string;
  document_type: string;
  invoice_date: string;
  due_date: string | null;
  currency_code: string;
  total_fc: string;
  total_base: string;
  paid_base: string;
  status: string;
  is_export: boolean;
  parties?: { name: string } | { name: string }[] | null;
}

export function SalesClient({
  initialTab = "list",
  invoices,
  customers,
  products,
  warehouses,
  bankAccounts,
  companyStateCode,
}: {
  initialTab?: "list" | "create" | "receipts";
  invoices: SalesInvoiceRow[];
  customers: { id: string; name: string; state_code: string | null; currency_code: string }[];
  products: { id: string; sku: string; name: string; hsn_sac_code: string | null; sales_price: string }[];
  warehouses: { id: string; code: string; name: string }[];
  bankAccounts: AccountRecord[];
  companyStateCode: string;
}) {
  const router = useRouter();
  const [activeTab, setActiveTab] = React.useState<"list" | "create" | "receipts">(initialTab);
  React.useEffect(() => {
    setActiveTab(initialTab);
  }, [initialTab]);
  const [busy, setBusy] = React.useState(false);
  const [postingId, setPostingId] = React.useState<string | null>(null);
  const [receiptFxLoading, setReceiptFxLoading] = React.useState(false);
  const [feedback, setFeedback] = React.useState<{ type: "ok" | "err"; text: string } | null>(null);
  const [confirmOpen, setConfirmOpen] = React.useState(false);
  const [postNow, setPostNow] = React.useState(true);

  const [invoiceNumber, setInvoiceNumber] = React.useState(`NG-INV-${Date.now().toString().slice(-5)}`);
  const [documentType, setDocumentType] = React.useState<"invoice" | "export_invoice" | "credit_note" | "sales_return">("invoice");
  const [invoiceDate, setInvoiceDate] = React.useState(new Date().toISOString().slice(0, 10));
  const [dueDate, setDueDate] = React.useState("");
  const [partyId, setPartyId] = React.useState(customers[0]?.id ?? "");
  const [posState, setPosState] = React.useState(companyStateCode);
  const [isExport, setIsExport] = React.useState(false);
  const [exportType, setExportType] = React.useState<"lut_zero_rated" | "with_igst">("lut_zero_rated");
  const [currencyCode, setCurrencyCode] = React.useState("INR");
  const [exchangeRate, setExchangeRate] = React.useState("1.000000");
  const [fxLoading, setFxLoading] = React.useState(false);

  const loadInvoiceFx = React.useCallback(async (curr: string, date: string, live = false) => {
    setFxLoading(true);
    const quote = await fetchFxRateToInr(curr, date, live);
    setFxLoading(false);
    if (quote.rate) {
      setExchangeRate(quote.rate);
    } else if (quote.error) {
      setFeedback({ type: "err", text: quote.error });
    }
  }, []);

  const [items, setItems] = React.useState([
    {
      productId: products[0]?.id ?? "",
      warehouseId: warehouses[0]?.id ?? "",
      description: products[0]?.name ?? "",
      hsnSacCode: products[0]?.hsn_sac_code ?? "",
      quantity: "100",
      unitCode: "KG",
      rateFc: String(products[0]?.sales_price ?? "0"),
      discountFc: "0",
      gstRatePercent: "5",
    },
  ]);

  // Customer Receipt State
  const [receiptForm, setReceiptForm] = React.useState({
    receiptNumber: `NG-RCP-${Date.now().toString().slice(-5)}`,
    receiptDate: new Date().toISOString().slice(0, 10),
    partyId: customers[0]?.id ?? "",
    depositAccountId: bankAccounts[0]?.id ?? "",
    paymentMethod: "bank_transfer",
    referenceNumber: "",
    currencyCode: "INR",
    exchangeRate: "1.000000",
    amountFc: "",
    allocateInvoiceId: "",
  });

  // Live GST & Total Preview before posting
  const preview = React.useMemo(() => {
    let taxableBase = 0;
    let cgst = 0;
    let sgst = 0;
    let igst = 0;
    let totalBase = 0;
    for (const item of items) {
      const b = computeGstLine(
        {
          description: item.description || "Item",
          quantity: item.quantity || "0",
          rateFc: item.rateFc || "0",
          discountFc: item.discountFc || "0",
          gstRatePercent: item.gstRatePercent || "0",
          isExport,
          exportType,
        },
        {
          companyStateCode,
          placeOfSupplyStateCode: posState,
          exchangeRate,
        }
      );
      taxableBase += Number(b.taxableBase);
      cgst += Number(b.cgstBase);
      sgst += Number(b.sgstBase) + Number(b.utgstBase);
      igst += Number(b.igstBase);
      totalBase += Number(b.lineTotalBase);
    }
    return { taxableBase, cgst, sgst, igst, totalBase };
  }, [items, isExport, exportType, companyStateCode, posState, exchangeRate]);

  const handleSaveInvoice = async () => {
    setBusy(true);
    setFeedback(null);
    const res = await createSalesInvoiceAction(
      {
        invoiceNumber,
        documentType,
        invoiceDate,
        dueDate,
        partyId,
        placeOfSupplyState: posState,
        isExport,
        exportType: isExport ? exportType : undefined,
        currencyCode,
        exchangeRate,
        items,
      },
      postNow
    );
    setBusy(false);
    setConfirmOpen(false);
    if (res.error) setFeedback({ type: "err", text: res.error });
    else {
      setFeedback({
        type: "ok",
        text: postNow
          ? `Sales invoice ${invoiceNumber} posted with journal, GST & inventory entries.`
          : `Draft invoice ${invoiceNumber} saved.`,
      });
      setInvoiceNumber(`NG-INV-${Date.now().toString().slice(-5)}`);
      router.refresh();
    }
  };

  const handleRecordReceipt = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setFeedback(null);
    const res = await recordCustomerReceiptAction(receiptForm);
    setBusy(false);
    if (res.error) setFeedback({ type: "err", text: res.error });
    else {
      setFeedback({ type: "ok", text: `Receipt ${receiptForm.receiptNumber} posted.` });
      setReceiptForm({
        ...receiptForm,
        receiptNumber: `NG-RCP-${Date.now().toString().slice(-5)}`,
        amountFc: "",
      });
      router.refresh();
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

      <Tabs value={activeTab} onValueChange={(v) => setActiveTab(v as typeof activeTab)}>
        <TabsList className="w-full sm:w-auto">
          <TabsTrigger value="list">Sales Invoices &amp; Credit Notes</TabsTrigger>
          <TabsTrigger value="create">Create Invoice</TabsTrigger>
          <TabsTrigger value="receipts">Customer Receipts</TabsTrigger>
        </TabsList>

        <TabsContent value="list">
          <DataTable
            data={invoices}
            getRowKey={(r) => r.id}
            searchPlaceholder="Search invoice #, customer..."
            searchFilter={(r, q) => {
              const p = Array.isArray(r.parties) ? r.parties[0] : r.parties;
              return (
                r.invoice_number.toLowerCase().includes(q) ||
                (p?.name ?? "").toLowerCase().includes(q)
              );
            }}
            emptyMessage="No sales invoices yet. Create a domestic tax invoice or export invoice."
            columns={[
              {
                key: "num",
                header: "Invoice #",
                render: (r) => (
                  <Link href={`/sales/${r.id}`} className="font-mono text-xs font-semibold text-[var(--brand-forest)] dark:text-[var(--brand-gold)] hover:underline">
                    {r.invoice_number}
                  </Link>
                ),
              },
              { key: "date", header: "Date", render: (r) => r.invoice_date },
              {
                key: "party",
                header: "Customer",
                render: (r) => {
                  const p = Array.isArray(r.parties) ? r.parties[0] : r.parties;
                  return p?.name ?? "-";
                },
              },
              { key: "cur", header: "Curr", render: (r) => r.currency_code },
              { key: "total", header: "Total (INR)", align: "right", render: (r) => <MoneyDisplay amount={r.total_base} /> },
              {
                key: "due",
                header: "Balance Due",
                align: "right",
                render: (r) => (
                  <MoneyDisplay amount={Math.max(0, Number(r.total_base) - Number(r.paid_base))} />
                ),
              },
              { key: "status", header: "Status", render: (r) => <StatusBadge status={r.status} /> },
              {
                key: "act",
                header: "Actions",
                align: "right",
                render: (r) => (
                  <div className="flex justify-end gap-1">
                    {r.status === "draft" ? (
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={postingId === r.id}
                        onClick={async () => {
                          setPostingId(r.id);
                          setFeedback(null);
                          const res = await postSalesInvoiceAction(r.id);
                          setPostingId(null);
                          if (res.error) setFeedback({ type: "err", text: res.error });
                          else {
                            setFeedback({
                              type: "ok",
                              text: `Invoice ${r.invoice_number} posted to ledger & inventory.`,
                            });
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
                    <Button size="sm" variant="ghost" asChild>
                      <Link href={`/sales/${r.id}`} title="Print / View Invoice">
                        <Printer className="h-3.5 w-3.5" />
                      </Link>
                    </Button>
                  </div>
                ),
              },
            ]}
          />
        </TabsContent>

        <TabsContent value="create">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <ReceiptText className="h-4 w-4 text-[var(--brand-gold)]" />
                Sales & Export Invoice Builder
              </CardTitle>
              <CardDescription>
                Live GST, multi-currency INR conversion, and COGS/Inventory posting preview
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4 p-4 pt-0 sm:p-5 sm:pt-0">
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 sm:gap-3">
                <div className="space-y-1">
                  <Label className="text-xs">Invoice #</Label>
                  <Input value={invoiceNumber} onChange={(e) => setInvoiceNumber(e.target.value)} />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">Document Type</Label>
                  <Select value={documentType} onChange={(e) => setDocumentType(e.target.value as typeof documentType)}>
                    <option value="invoice">Tax Invoice</option>
                    <option value="export_invoice">Export Invoice</option>
                    <option value="credit_note">Credit Note</option>
                    <option value="sales_return">Sales Return</option>
                  </Select>
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">Invoice Date</Label>
                  <Input type="date" value={invoiceDate} onChange={(e) => setInvoiceDate(e.target.value)} />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">Due Date</Label>
                  <Input type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 sm:gap-3">
                <div className="col-span-2 space-y-1 sm:col-span-1">
                  <Label className="text-xs">Customer</Label>
                  <Select
                    value={partyId}
                    onChange={(e) => {
                      const nextId = e.target.value;
                      setPartyId(nextId);
                      const c = customers.find((x) => x.id === nextId);
                      if (c) {
                        const nextPos = c.state_code || companyStateCode;
                        const nextCurrency = c.currency_code || "INR";
                        const exportCust = nextPos === "97" || nextCurrency !== "INR";
                        setPosState(nextPos);
                        setCurrencyCode(nextCurrency);
                        setIsExport(exportCust);
                        void loadInvoiceFx(nextCurrency, invoiceDate);
                        if (exportCust && documentType === "invoice") {
                          setDocumentType("export_invoice");
                        } else if (!exportCust && documentType === "export_invoice") {
                          setDocumentType("invoice");
                        }
                      }
                    }}
                  >
                    <option value="">Select Customer</option>
                    {customers.map((c) => (
                      <option key={c.id} value={c.id}>{c.name}</option>
                    ))}
                  </Select>
                </div>
                <div className="col-span-2 space-y-1 sm:col-span-1">
                  <Label className="text-xs">Place of Supply</Label>
                  <Select value={posState} onChange={(e) => setPosState(e.target.value)}>
                    {INDIAN_STATES.map((s) => (
                      <option key={s.code} value={s.code}>{s.code} — {s.name}</option>
                    ))}
                  </Select>
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">Currency</Label>
                  <Select
                    value={currencyCode}
                    onChange={(e) => {
                      const nextCurr = e.target.value;
                      setCurrencyCode(nextCurr);
                      void loadInvoiceFx(nextCurr, invoiceDate);
                    }}
                  >
                    {WORLD_CURRENCIES.map((cur) => (
                      <option key={cur.code} value={cur.code}>
                        {cur.code} — {cur.name}
                      </option>
                    ))}
                  </Select>
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">FX Rate to INR</Label>
                  <div className="flex gap-1.5">
                    <Input type="number" step="0.000001" inputMode="decimal" className="min-w-0" value={exchangeRate} onChange={(e) => setExchangeRate(e.target.value)} />
                    <Button
                      type="button"
                      size="icon"
                      variant="outline"
                      className="shrink-0"
                      title="Fetch live FX rate to INR"
                      disabled={fxLoading || currencyCode === "INR"}
                      onClick={() => void loadInvoiceFx(currencyCode, invoiceDate, true)}
                    >
                      <RefreshCw className={`h-3.5 w-3.5 ${fxLoading ? "animate-spin" : ""}`} />
                    </Button>
                  </div>
                </div>
              </div>

              <div className="flex flex-col gap-3 rounded-md bg-[var(--bg-subtle)] px-3 py-2 sm:flex-row sm:flex-wrap sm:items-center sm:gap-6">
                <div className="flex items-center gap-2">
                  <Switch checked={isExport} onCheckedChange={setIsExport} />
                  <Label>Export Supply</Label>
                </div>
                {isExport ? (
                  <Select value={exportType} onChange={(e) => setExportType(e.target.value as typeof exportType)} className="w-full sm:w-56">
                    <option value="lut_zero_rated">Zero-Rated under LUT (0% IGST)</option>
                    <option value="with_igst">Export with Payment of IGST</option>
                  </Select>
                ) : null}
              </div>

              {items.map((item, idx) => (
                <div key={idx} className="space-y-2 rounded-lg border border-[var(--border-default)] bg-[var(--bg-subtle)]/25 p-3">
                  <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                    <span>Line Item #{idx + 1}</span>
                    {items.length > 1 ? (
                      <button
                        type="button"
                        onClick={() => setItems(items.filter((_, i) => i !== idx))}
                        className="inline-flex items-center gap-1 text-[var(--status-danger)] hover:underline cursor-pointer"
                      >
                        <Trash2 className="h-3 w-3" /> Remove
                      </button>
                    ) : null}
                  </div>
                  <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-12">
                  <div className="col-span-2 sm:col-span-3">
                    <Label className="text-[10px]">Product</Label>
                    <Select
                      value={item.productId}
                      onChange={(e) => {
                        const p = products.find((x) => x.id === e.target.value);
                        const next = [...items];
                        next[idx]!.productId = e.target.value;
                        if (p) {
                          next[idx]!.description = p.name;
                          next[idx]!.hsnSacCode = p.hsn_sac_code ?? "";
                          next[idx]!.rateFc = String(p.sales_price ?? "0");
                        }
                        setItems(next);
                      }}
                    >
                      <option value="">Custom Item</option>
                      {products.map((p) => (
                        <option key={p.id} value={p.id}>{p.sku} — {p.name}</option>
                      ))}
                    </Select>
                  </div>
                  <div className="col-span-2 sm:col-span-2">
                    <Label className="text-[10px]">Warehouse</Label>
                    <Select
                      value={item.warehouseId}
                      onChange={(e) => {
                        const next = [...items];
                        next[idx]!.warehouseId = e.target.value;
                        setItems(next);
                      }}
                    >
                      {warehouses.map((w) => (
                        <option key={w.id} value={w.id}>{w.code}</option>
                      ))}
                    </Select>
                  </div>
                  <div className="col-span-2 sm:col-span-3">
                    <Label className="text-[10px]">Description</Label>
                    <Input
                      value={item.description}
                      onChange={(e) => {
                        const next = [...items];
                        next[idx]!.description = e.target.value;
                        setItems(next);
                      }}
                    />
                  </div>
                  <div className="col-span-1 sm:col-span-1">
                    <Label className="text-[10px]">Qty</Label>
                    <Input
                      type="number"
                      step="0.01"
                      value={item.quantity}
                      onChange={(e) => {
                        const next = [...items];
                        next[idx]!.quantity = e.target.value;
                        setItems(next);
                      }}
                    />
                  </div>
                  <div className="col-span-1 sm:col-span-2">
                    <Label className="text-[10px]">Rate ({currencyCode})</Label>
                    <Input
                      type="number"
                      step="0.01"
                      value={item.rateFc}
                      onChange={(e) => {
                        const next = [...items];
                        next[idx]!.rateFc = e.target.value;
                        setItems(next);
                      }}
                    />
                  </div>
                  <div className="col-span-2 sm:col-span-1">
                    <Label className="text-[10px]">GST %</Label>
                    <Input
                      type="number"
                      value={item.gstRatePercent}
                      onChange={(e) => {
                        const next = [...items];
                        next[idx]!.gstRatePercent = e.target.value;
                        setItems(next);
                      }}
                    />
                  </div>
                  </div>
                </div>
              ))}

              <div className="flex flex-wrap items-center justify-between gap-4 border-t border-[var(--border-default)] pt-4">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() =>
                    setItems([
                      ...items,
                      {
                        productId: products[0]?.id ?? "",
                        warehouseId: warehouses[0]?.id ?? "",
                        description: "",
                        hsnSacCode: "",
                        quantity: "1",
                        unitCode: "KG",
                        rateFc: "0",
                        discountFc: "0",
                        gstRatePercent: "5",
                      },
                    ])
                  }
                >
                  <Plus className="h-4 w-4" /> Add Line Item
                </Button>

                <div className="space-y-1 text-right text-xs">
                  <div>Taxable (INR): <MoneyDisplay amount={preview.taxableBase} /></div>
                  <div>CGST: <MoneyDisplay amount={preview.cgst} /> · SGST: <MoneyDisplay amount={preview.sgst} /> · IGST: <MoneyDisplay amount={preview.igst} /></div>
                  <div className="text-base font-semibold">Grand Total (INR): <MoneyDisplay amount={preview.totalBase} /></div>
                </div>
              </div>

              <div className="flex flex-col gap-2 sm:flex-row sm:justify-end">
                <Button
                  variant="outline"
                  className="w-full sm:w-auto"
                  disabled={busy || !partyId}
                  onClick={() => {
                    setPostNow(false);
                    setConfirmOpen(true);
                  }}
                >
                  Save Draft
                </Button>
                <Button
                  className="w-full sm:w-auto"
                  disabled={busy || !partyId}
                  onClick={() => {
                    setPostNow(true);
                    setConfirmOpen(true);
                  }}
                >
                  Create & Post Invoice
                </Button>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="receipts">
          <Card>
            <CardHeader>
              <CardTitle>Record Customer Receipt & Invoice Allocation</CardTitle>
              <CardDescription>Supports INR & foreign currency receipts with automatic Realised FX Gain/Loss</CardDescription>
            </CardHeader>
            <CardContent className="p-4 pt-0 sm:p-5 sm:pt-0">
              <form onSubmit={handleRecordReceipt} className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 sm:gap-3">
                <div className="space-y-1">
                  <Label className="text-xs">Receipt #</Label>
                  <Input required value={receiptForm.receiptNumber} onChange={(e) => setReceiptForm({ ...receiptForm, receiptNumber: e.target.value })} />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">Date</Label>
                  <Input type="date" required value={receiptForm.receiptDate} onChange={(e) => setReceiptForm({ ...receiptForm, receiptDate: e.target.value })} />
                </div>
                <div className="col-span-2 space-y-1 sm:col-span-1">
                  <Label className="text-xs">Customer</Label>
                  <Select value={receiptForm.partyId} onChange={(e) => setReceiptForm({ ...receiptForm, partyId: e.target.value })}>
                    {customers.map((c) => (
                      <option key={c.id} value={c.id}>{c.name}</option>
                    ))}
                  </Select>
                </div>
                <div className="col-span-2 space-y-1 sm:col-span-1">
                  <Label className="text-xs">Deposit To (Cash/Bank)</Label>
                  <Select value={receiptForm.depositAccountId} onChange={(e) => setReceiptForm({ ...receiptForm, depositAccountId: e.target.value })}>
                    {bankAccounts.map((a) => (
                      <option key={a.id} value={a.id}>{a.code} — {a.name}</option>
                    ))}
                  </Select>
                </div>
                <div className="col-span-2 space-y-1 sm:col-span-1">
                  <Label className="text-xs">Allocate to Invoice (Optional)</Label>
                  <Select value={receiptForm.allocateInvoiceId} onChange={(e) => setReceiptForm({ ...receiptForm, allocateInvoiceId: e.target.value })}>
                    <option value="">Advance / Unallocated</option>
                    {invoices
                      .filter((i) => i.status === "posted" && Number(i.total_base) > Number(i.paid_base))
                      .map((i) => (
                        <option key={i.id} value={i.id}>
                          {i.invoice_number} (Due ₹{(Number(i.total_base) - Number(i.paid_base)).toFixed(2)})
                        </option>
                      ))}
                  </Select>
                </div>
                <div className="col-span-2 grid grid-cols-2 gap-2 sm:col-span-1">
                  <div className="space-y-1">
                    <Label className="text-xs">Currency</Label>
                    <Select
                      value={receiptForm.currencyCode}
                      onChange={async (e) => {
                        const nextCurr = e.target.value;
                        setReceiptForm((prev) => ({ ...prev, currencyCode: nextCurr }));
                        const q = await fetchFxRateToInr(nextCurr, receiptForm.receiptDate);
                        if (q.rate) {
                          setReceiptForm((prev) => ({ ...prev, currencyCode: nextCurr, exchangeRate: q.rate }));
                        }
                      }}
                    >
                      {WORLD_CURRENCIES.map((cur) => (
                        <option key={cur.code} value={cur.code}>
                          {cur.code} — {cur.name}
                        </option>
                      ))}
                    </Select>
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs">FX Rate</Label>
                    <div className="flex gap-1">
                      <Input type="number" step="0.000001" inputMode="decimal" className="min-w-0" value={receiptForm.exchangeRate} onChange={(e) => setReceiptForm({ ...receiptForm, exchangeRate: e.target.value })} />
                      <Button
                        type="button"
                        size="icon"
                        variant="outline"
                        className="shrink-0"
                        title="Auto FX Rate"
                        disabled={receiptForm.currencyCode === "INR" || receiptFxLoading}
                        onClick={async () => {
                          setReceiptFxLoading(true);
                          const q = await fetchFxRateToInr(receiptForm.currencyCode, receiptForm.receiptDate, true);
                          setReceiptFxLoading(false);
                          if (q.rate) setReceiptForm((prev) => ({ ...prev, exchangeRate: q.rate }));
                        }}
                      >
                        <RefreshCw className={`h-3.5 w-3.5 ${receiptFxLoading ? "animate-spin" : ""}`} />
                      </Button>
                    </div>
                  </div>
                </div>
                <div className="col-span-2 space-y-1 sm:col-span-1">
                  <Label className="text-xs">Amount Received ({receiptForm.currencyCode})</Label>
                  <Input type="number" step="0.01" inputMode="decimal" required value={receiptForm.amountFc} onChange={(e) => setReceiptForm({ ...receiptForm, amountFc: e.target.value })} />
                </div>
                <div className="col-span-2 flex items-end pt-1 sm:col-span-1 sm:pt-0">
                  <Button type="submit" className="w-full" disabled={busy}>
                    {busy ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        Posting...
                      </>
                    ) : (
                      "Post Receipt"
                    )}
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      <ConfirmDialog
        open={confirmOpen}
        onOpenChange={setConfirmOpen}
        title={postNow ? `Post Sales Invoice ${invoiceNumber}` : `Save Draft ${invoiceNumber}`}
        description={
          postNow
            ? `Posting will record ₹${preview.totalBase.toFixed(2)} to Accounts Receivable, Sales, GST Output, and deduct Inventory COGS.`
            : "Save invoice as a draft without affecting the ledger or stock."
        }
        confirmLabel={postNow ? "Post Invoice" : "Save Draft"}
        loading={busy}
        onConfirm={handleSaveInvoice}
      />
    </div>
  );
}
