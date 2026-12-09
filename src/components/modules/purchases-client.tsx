"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Loader2, Receipt, RefreshCw } from "lucide-react";
import { WORLD_CURRENCIES } from "@/lib/constants/currencies";
import { fetchFxRateToInr } from "@/lib/utils/fx-client";
import { createAndPostPurchaseBillAction } from "@/lib/services/operations-service";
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

export interface PurchaseBillRow {
  id: string;
  bill_number: string;
  supplier_invoice_number: string | null;
  bill_date: string;
  currency_code: string;
  total_base: string;
  paid_base: string;
  status: string;
  is_import: boolean;
  parties?: { name: string } | { name: string }[] | null;
}

export function PurchasesClient({
  initialTab = "list",
  bills,
  suppliers,
  products,
  warehouses,
}: {
  initialTab?: "list" | "create";
  bills: PurchaseBillRow[];
  suppliers: { id: string; name: string }[];
  products: { id: string; sku: string; name: string; hsn_sac_code: string | null; purchase_price: string }[];
  warehouses: { id: string; code: string; name: string }[];
}) {
  const router = useRouter();
  const [activeTab, setActiveTab] = React.useState<"list" | "create">(initialTab);
  React.useEffect(() => {
    setActiveTab(initialTab);
  }, [initialTab]);
  const [busy, setBusy] = React.useState(false);
  const [fxLoading, setFxLoading] = React.useState(false);
  const [feedback, setFeedback] = React.useState<{ type: "ok" | "err"; text: string } | null>(null);

  const [form, setForm] = React.useState({
    billNumber: `NG-BILL-${Date.now().toString().slice(-5)}`,
    supplierInvoiceNumber: "",
    billDate: new Date().toISOString().slice(0, 10),
    dueDate: "",
    partyId: suppliers[0]?.id ?? "",
    isImport: false,
    isReverseCharge: false,
    currencyCode: "INR",
    exchangeRate: "1.000000",
    warehouseId: warehouses[0]?.id ?? "",
    productId: products[0]?.id ?? "",
    description: products[0]?.name ?? "",
    hsnSacCode: products[0]?.hsn_sac_code ?? "",
    quantity: "100",
    rateFc: String(products[0]?.purchase_price ?? "0"),
    gstRatePercent: "5",
    freightBase: "0",
    postImmediately: true,
  });

  const currencyOptions = React.useMemo(
    () =>
      WORLD_CURRENCIES.map((cur) => (
        <option key={cur.code} value={cur.code}>
          {cur.code} — {cur.name}
        </option>
      )),
    []
  );

  const preview = React.useMemo(() => {
    const qty = Number(form.quantity) || 0;
    const rate = Number(form.rateFc) || 0;
    const fx = Number(form.exchangeRate) || 1;
    const freight = Number(form.freightBase) || 0;
    const gstPct = form.isImport ? 0 : Number(form.gstRatePercent) || 0;
    const taxableBase = qty * rate * fx;
    const gstAmount = (taxableBase * gstPct) / 100;
    const totalBase = taxableBase + gstAmount + freight;
    return { taxableBase, gstAmount, freight, totalBase };
  }, [form.quantity, form.rateFc, form.exchangeRate, form.freightBase, form.gstRatePercent, form.isImport]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setFeedback(null);
    const res = await createAndPostPurchaseBillAction(form);
    setBusy(false);
    if (res.error) setFeedback({ type: "err", text: res.error });
    else {
      setFeedback({ type: "ok", text: `Purchase Bill ${form.billNumber} posted to inventory & ledger.` });
      setForm({ ...form, billNumber: `NG-BILL-${Date.now().toString().slice(-5)}`, supplierInvoiceNumber: "" });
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

      <Tabs value={activeTab} onValueChange={(v) => setActiveTab(v as typeof activeTab)}>
        <TabsList className="grid w-full grid-cols-2 sm:inline-flex sm:w-auto">
          <TabsTrigger value="list">Supplier Bills</TabsTrigger>
          <TabsTrigger value="create">Record Purchase Bill</TabsTrigger>
        </TabsList>

        <TabsContent value="list">
          <DataTable
            data={bills}
            getRowKey={(b) => b.id}
            searchPlaceholder="Search bill #, supplier..."
            searchFilter={(b, q) => {
              const p = Array.isArray(b.parties) ? b.parties[0] : b.parties;
              return (
                b.bill_number.toLowerCase().includes(q) ||
                (p?.name ?? "").toLowerCase().includes(q)
              );
            }}
            emptyMessage="No purchase bills recorded yet."
            columns={[
              { key: "num", header: "Bill #", render: (b) => <span className="font-mono text-xs font-semibold">{b.bill_number}</span> },
              { key: "date", header: "Date", render: (b) => b.bill_date },
              {
                key: "sup",
                header: "Supplier",
                render: (b) => {
                  const p = Array.isArray(b.parties) ? b.parties[0] : b.parties;
                  return p?.name ?? "-";
                },
              },
              { key: "type", header: "Scope", render: (b) => (b.is_import ? "Import" : "Domestic") },
              { key: "tot", header: "Total (INR)", align: "right", render: (b) => <MoneyDisplay amount={b.total_base} /> },
              { key: "status", header: "Status", render: (b) => <StatusBadge status={b.status} /> },
            ]}
          />
        </TabsContent>

        <TabsContent value="create">
          <Card>
            <CardHeader className="p-4 sm:p-5">
              <CardTitle className="flex items-center gap-2 text-base sm:text-lg">
                <Receipt className="h-4 w-4 shrink-0 text-[var(--brand-gold)]" />
                Record Purchase Bill
              </CardTitle>
              <CardDescription>
                Posts Inventory Asset, Input GST, Accounts Payable, and Stock Receipt atomically
              </CardDescription>
            </CardHeader>
            <CardContent className="p-4 pt-0 sm:p-5 sm:pt-0">
              <form onSubmit={handleSubmit} className="space-y-4">
                {/* Bill & Supplier */}
                <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 sm:gap-3">
                  <div className="space-y-1">
                    <Label className="text-xs">Internal Bill #</Label>
                    <Input
                      required
                      value={form.billNumber}
                      onChange={(e) => setForm({ ...form, billNumber: e.target.value })}
                    />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs">Supplier Invoice #</Label>
                    <Input
                      placeholder="Optional ref"
                      value={form.supplierInvoiceNumber}
                      onChange={(e) => setForm({ ...form, supplierInvoiceNumber: e.target.value })}
                    />
                  </div>
                  <div className="col-span-2 space-y-1 sm:col-span-1">
                    <Label className="text-xs">Bill Date</Label>
                    <Input
                      type="date"
                      required
                      value={form.billDate}
                      onChange={(e) => setForm({ ...form, billDate: e.target.value })}
                    />
                  </div>
                  <div className="col-span-2 space-y-1 sm:col-span-1">
                    <Label className="text-xs">Supplier</Label>
                    <Select
                      required
                      value={form.partyId}
                      onChange={(e) => setForm({ ...form, partyId: e.target.value })}
                    >
                      <option value="">Select Supplier</option>
                      {suppliers.map((s) => (
                        <option key={s.id} value={s.id}>{s.name}</option>
                      ))}
                    </Select>
                  </div>
                </div>

                {/* Item & Warehouse Inward */}
                <div className="space-y-2.5 rounded-lg border border-[var(--border-default)] bg-[var(--bg-subtle)]/35 p-3 sm:p-4">
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                    Item &amp; Stock Inward
                  </div>
                  <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 sm:gap-3">
                    <div className="col-span-2 space-y-1 sm:col-span-1">
                      <Label className="text-xs">Product</Label>
                      <Select
                        required
                        value={form.productId}
                        onChange={(e) => {
                          const p = products.find((x) => x.id === e.target.value);
                          setForm({
                            ...form,
                            productId: e.target.value,
                            description: p?.name ?? "",
                            hsnSacCode: p?.hsn_sac_code ?? "",
                            rateFc: String(p?.purchase_price ?? "0"),
                          });
                        }}
                      >
                        {products.map((p) => (
                          <option key={p.id} value={p.id}>{p.sku} — {p.name}</option>
                        ))}
                      </Select>
                    </div>
                    <div className="col-span-2 space-y-1 sm:col-span-1">
                      <Label className="text-xs">Warehouse</Label>
                      <Select
                        required
                        value={form.warehouseId}
                        onChange={(e) => setForm({ ...form, warehouseId: e.target.value })}
                      >
                        {warehouses.map((w) => (
                          <option key={w.id} value={w.id}>{w.code} — {w.name}</option>
                        ))}
                      </Select>
                    </div>
                    <div className="space-y-1">
                      <Label className="text-xs">Quantity</Label>
                      <Input
                        type="number"
                        step="0.01"
                        inputMode="decimal"
                        required
                        value={form.quantity}
                        onChange={(e) => setForm({ ...form, quantity: e.target.value })}
                      />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-xs">Rate ({form.currencyCode})</Label>
                      <Input
                        type="number"
                        step="0.01"
                        inputMode="decimal"
                        required
                        value={form.rateFc}
                        onChange={(e) => setForm({ ...form, rateFc: e.target.value })}
                      />
                    </div>
                  </div>
                </div>

                {/* Currency, Tax & Freight */}
                <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 sm:gap-3">
                  <div className="space-y-1">
                    <Label className="text-xs">Currency</Label>
                    <Select
                      value={form.currencyCode}
                      onChange={async (e) => {
                        const nextCurr = e.target.value;
                        setForm((prev) => ({ ...prev, currencyCode: nextCurr }));
                        const q = await fetchFxRateToInr(nextCurr, form.billDate);
                        if (q.rate) {
                          setForm((prev) => ({ ...prev, currencyCode: nextCurr, exchangeRate: q.rate }));
                        }
                      }}
                    >
                      {currencyOptions}
                    </Select>
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs">FX Rate to INR</Label>
                    <div className="flex gap-1.5">
                      <Input
                        type="number"
                        step="0.000001"
                        inputMode="decimal"
                        className="min-w-0"
                        value={form.exchangeRate}
                        onChange={(e) => setForm({ ...form, exchangeRate: e.target.value })}
                      />
                      <Button
                        type="button"
                        size="icon"
                        variant="outline"
                        className="shrink-0"
                        title="Fetch live FX rate to INR"
                        disabled={form.currencyCode === "INR" || fxLoading}
                        onClick={async () => {
                          setFxLoading(true);
                          const q = await fetchFxRateToInr(form.currencyCode, form.billDate, true);
                          setFxLoading(false);
                          if (q.rate) setForm((prev) => ({ ...prev, exchangeRate: q.rate }));
                        }}
                      >
                        <RefreshCw className={`h-3.5 w-3.5 ${fxLoading ? "animate-spin" : ""}`} />
                      </Button>
                    </div>
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs">GST % (Domestic)</Label>
                    <Input
                      type="number"
                      inputMode="decimal"
                      disabled={form.isImport}
                      value={form.gstRatePercent}
                      onChange={(e) => setForm({ ...form, gstRatePercent: e.target.value })}
                    />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs">Freight (INR)</Label>
                    <Input
                      type="number"
                      step="0.01"
                      inputMode="decimal"
                      value={form.freightBase}
                      onChange={(e) => setForm({ ...form, freightBase: e.target.value })}
                    />
                  </div>
                </div>

                {/* Tax Treatment Options */}
                <div className="grid grid-cols-1 gap-2 rounded-lg border border-[var(--border-default)] bg-[var(--bg-subtle)]/50 p-3 sm:grid-cols-2 sm:gap-4">
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <div className="text-xs font-medium">Import Purchase</div>
                      <div className="text-[11px] text-[var(--text-muted)]">Zero domestic GST; overseas vendor</div>
                    </div>
                    <Switch checked={form.isImport} onCheckedChange={(v) => setForm({ ...form, isImport: v })} />
                  </div>
                  <div className="flex items-center justify-between gap-3 border-t border-[var(--border-default)] pt-2 sm:border-l sm:border-t-0 sm:pl-4 sm:pt-0">
                    <div>
                      <div className="text-xs font-medium">Reverse Charge (RCM)</div>
                      <div className="text-[11px] text-[var(--text-muted)]">Self-assessed GST liability</div>
                    </div>
                    <Switch checked={form.isReverseCharge} onCheckedChange={(v) => setForm({ ...form, isReverseCharge: v })} />
                  </div>
                </div>

                {/* Summary & Submit */}
                <div className="flex flex-col gap-3 border-t border-[var(--border-default)] pt-4 sm:flex-row sm:items-center sm:justify-between">
                  <div className="space-y-0.5 text-xs text-[var(--text-secondary)]">
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5">
                      <span>
                        Taxable: <MoneyDisplay amount={preview.taxableBase} />
                      </span>
                      <span>
                        GST: <MoneyDisplay amount={preview.gstAmount} />
                      </span>
                      <span>
                        Freight: <MoneyDisplay amount={preview.freight} />
                      </span>
                    </div>
                    <div className="text-sm font-semibold text-[var(--text-primary)]">
                      Estimated Total (INR): <MoneyDisplay amount={preview.totalBase} />
                    </div>
                  </div>

                  <Button
                    type="submit"
                    className="w-full sm:w-auto"
                    disabled={busy || !form.partyId || !form.productId}
                  >
                    {busy ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        Posting...
                      </>
                    ) : (
                      "Post Purchase Bill & Stock Inward"
                    )}
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
