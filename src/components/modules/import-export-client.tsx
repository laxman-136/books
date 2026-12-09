"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Globe2, Loader2, RefreshCw } from "lucide-react";
import { INCOTERMS } from "@/lib/constants/india";
import { WORLD_CURRENCIES } from "@/lib/constants/currencies";
import { fetchFxRateToInr } from "@/lib/utils/fx-client";
import type { AllocationMethod } from "@/lib/trade/engine";
import {
  addImportShipmentCostAndAllocateAction,
  createExportShipmentAction,
  createImportShipmentAction,
  saveExchangeRateAction,
} from "@/lib/services/trade-banking-service";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { DataTable } from "@/components/shared/data-table";
import { MoneyDisplay } from "@/components/shared/money-display";
import { StatusBadge } from "@/components/shared/status-badge";

export interface ImportShipmentRow {
  id: string;
  shipment_number: string;
  supplier_country: string;
  incoterm: string;
  currency_code: string;
  exchange_rate: string;
  port_of_loading: string | null;
  port_of_destination: string | null;
  status: string;
  goods_value_base: string;
  total_landed_costs_base: string;
}

export interface ExportShipmentRow {
  id: string;
  shipment_number: string;
  destination_country: string;
  incoterm: string;
  currency_code: string;
  exchange_rate: string;
  port_of_loading: string | null;
  port_of_destination: string | null;
  status: string;
  payment_status: string;
  export_value_base: string;
  freight_base: string;
  insurance_base: string;
}

export interface ExchangeRateRow {
  id: string;
  from_currency: string;
  to_currency: string;
  rate: string;
  effective_date: string;
  source: string;
}

export function ImportExportClient({
  imports,
  exports,
  rates,
  suppliers,
  customers,
  importBills,
  exportInvoices,
}: {
  imports: ImportShipmentRow[];
  exports: ExportShipmentRow[];
  rates: ExchangeRateRow[];
  suppliers: { id: string; name: string }[];
  customers: { id: string; name: string }[];
  importBills: { id: string; bill_number: string }[];
  exportInvoices: { id: string; invoice_number: string }[];
}) {
  const router = useRouter();
  const [busy, setBusy] = React.useState(false);
  const [fxLoadingKey, setFxLoadingKey] = React.useState<string | null>(null);
  const [feedback, setFeedback] = React.useState<{ type: "ok" | "err"; text: string } | null>(null);

  const [impForm, setImpForm] = React.useState({
    shipmentNumber: `NG-IMP-${Date.now().toString().slice(-4)}`,
    supplierId: suppliers[0]?.id ?? "",
    supplierCountry: "Indonesia",
    incoterm: "CIF",
    currencyCode: "USD",
    exchangeRate: "85.000000",
    portOfLoading: "Belawan",
    portOfDestination: "Nhava Sheva (INNSA)",
    purchaseBillId: "",
    goodsValueFc: "10000",
    eta: "",
  });

  const [expForm, setExpForm] = React.useState({
    shipmentNumber: `NG-EXP-${Date.now().toString().slice(-4)}`,
    customerId: customers[0]?.id ?? "",
    destinationCountry: "UAE",
    incoterm: "FOB",
    currencyCode: "USD",
    exchangeRate: "85.000000",
    portOfLoading: "Cochin (INCOK)",
    portOfDestination: "Jebel Ali (AEJEA)",
    salesInvoiceId: "",
    exportValueFc: "15000",
    freightBase: "45000",
    insuranceBase: "8000",
    eta: "",
  });

  const [costForm, setCostForm] = React.useState({
    importShipmentId: imports[0]?.id ?? "",
    costType: "customs_duty",
    currencyCode: "INR",
    exchangeRate: "1.000000",
    amountFc: "",
    allocationMethod: "value" as AllocationMethod,
  });

  const [fxForm, setFxForm] = React.useState({
    fromCurrency: "USD",
    toCurrency: "INR",
    rate: "85.250000",
    effectiveDate: new Date().toISOString().slice(0, 10),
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

      <Tabs defaultValue="imports">
        <TabsList className="w-full sm:w-auto">
          <TabsTrigger value="imports">Import Shipments</TabsTrigger>
          <TabsTrigger value="exports">Export Shipments</TabsTrigger>
          <TabsTrigger value="landed">Landed Cost Allocator</TabsTrigger>
          <TabsTrigger value="fx">Multi-Currency &amp; FX Rates</TabsTrigger>
        </TabsList>

        <TabsContent value="imports" className="space-y-6">
          <DataTable
            data={imports}
            getRowKey={(r) => r.id}
            searchPlaceholder="Search import #, country, port..."
            searchFilter={(r, q) =>
              r.shipment_number.toLowerCase().includes(q) ||
              r.supplier_country.toLowerCase().includes(q)
            }
            emptyMessage="No import shipments created yet."
            columns={[
              { key: "num", header: "Shipment #", render: (r) => <span className="font-mono text-xs font-semibold">{r.shipment_number}</span> },
              { key: "origin", header: "Origin", render: (r) => `${r.supplier_country} (${r.port_of_loading ?? "-"})` },
              { key: "dest", header: "Port of Dest", render: (r) => r.port_of_destination ?? "-" },
              { key: "inco", header: "Incoterm", render: (r) => r.incoterm },
              { key: "val", header: "Goods (INR)", align: "right", render: (r) => <MoneyDisplay amount={r.goods_value_base} /> },
              { key: "lc", header: "Landed Costs", align: "right", render: (r) => <MoneyDisplay amount={r.total_landed_costs_base} /> },
              { key: "st", header: "Status", render: (r) => <StatusBadge status={r.status} /> },
            ]}
          />

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Globe2 className="h-4 w-4 text-[var(--brand-gold)]" />
                Register Import Shipment
              </CardTitle>
            </CardHeader>
            <CardContent>
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  setBusy(true);
                  const res = await createImportShipmentAction(impForm);
                  setBusy(false);
                  if (res.error) setFeedback({ type: "err", text: res.error });
                  else {
                    setFeedback({ type: "ok", text: `Import shipment ${impForm.shipmentNumber} registered.` });
                    router.refresh();
                  }
                }}
                className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 sm:gap-3"
              >
                <div className="space-y-1">
                  <Label className="text-xs">Shipment #</Label>
                  <Input required value={impForm.shipmentNumber} onChange={(e) => setImpForm({ ...impForm, shipmentNumber: e.target.value })} />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">Incoterm</Label>
                  <Select value={impForm.incoterm} onChange={(e) => setImpForm({ ...impForm, incoterm: e.target.value })}>
                    {INCOTERMS.map((i) => (
                      <option key={i.code} value={i.code}>{i.code} — {i.name}</option>
                    ))}
                  </Select>
                </div>
                <div className="col-span-2 space-y-1 sm:col-span-1">
                  <Label className="text-xs">Supplier</Label>
                  <Select required value={impForm.supplierId} onChange={(e) => setImpForm({ ...impForm, supplierId: e.target.value })}>
                    <option value="">Select Supplier</option>
                    {suppliers.map((s) => (
                      <option key={s.id} value={s.id}>{s.name}</option>
                    ))}
                  </Select>
                </div>
                <div className="col-span-2 space-y-1 sm:col-span-1">
                  <Label className="text-xs">Supplier Country</Label>
                  <Input required value={impForm.supplierCountry} onChange={(e) => setImpForm({ ...impForm, supplierCountry: e.target.value })} />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">Port of Loading</Label>
                  <Input value={impForm.portOfLoading} onChange={(e) => setImpForm({ ...impForm, portOfLoading: e.target.value })} />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">Port of Destination</Label>
                  <Input value={impForm.portOfDestination} onChange={(e) => setImpForm({ ...impForm, portOfDestination: e.target.value })} />
                </div>
                <div className="col-span-2 space-y-1 sm:col-span-1">
                  <Label className="text-xs">Currency &amp; Value</Label>
                  <div className="flex gap-1.5">
                    <Select
                      value={impForm.currencyCode}
                      onChange={async (e) => {
                        const nextCurr = e.target.value;
                        setImpForm((prev) => ({ ...prev, currencyCode: nextCurr }));
                        const q = await fetchFxRateToInr(nextCurr);
                        if (q.rate) setImpForm((prev) => ({ ...prev, currencyCode: nextCurr, exchangeRate: q.rate }));
                      }}
                      className="w-24 shrink-0"
                    >
                      {WORLD_CURRENCIES.map((c) => (
                        <option key={c.code} value={c.code}>{c.code}</option>
                      ))}
                    </Select>
                    <Input type="number" step="0.01" inputMode="decimal" className="min-w-0" value={impForm.goodsValueFc} onChange={(e) => setImpForm({ ...impForm, goodsValueFc: e.target.value })} />
                  </div>
                </div>
                <div className="col-span-2 space-y-1 sm:col-span-1">
                  <Label className="text-xs">FX Rate to INR</Label>
                  <div className="flex gap-1.5">
                    <Input type="number" step="0.000001" inputMode="decimal" className="min-w-0" value={impForm.exchangeRate} onChange={(e) => setImpForm({ ...impForm, exchangeRate: e.target.value })} />
                    <Button
                      type="button"
                      size="icon"
                      variant="outline"
                      className="shrink-0"
                      title="Fetch live FX rate to INR"
                      disabled={impForm.currencyCode === "INR" || fxLoadingKey === "imp"}
                      onClick={async () => {
                        setFxLoadingKey("imp");
                        const q = await fetchFxRateToInr(impForm.currencyCode, undefined, true);
                        setFxLoadingKey(null);
                        if (q.rate) setImpForm((prev) => ({ ...prev, exchangeRate: q.rate }));
                      }}
                    >
                      <RefreshCw className={`h-3.5 w-3.5 ${fxLoadingKey === "imp" ? "animate-spin" : ""}`} />
                    </Button>
                  </div>
                </div>
                <div className="col-span-2 space-y-1 sm:col-span-1">
                  <Label className="text-xs">Link Import Bill (Optional)</Label>
                  <Select value={impForm.purchaseBillId} onChange={(e) => setImpForm({ ...impForm, purchaseBillId: e.target.value })}>
                    <option value="">None</option>
                    {importBills.map((b) => (
                      <option key={b.id} value={b.id}>{b.bill_number}</option>
                    ))}
                  </Select>
                </div>
                <div className="col-span-2 flex items-end sm:col-span-1">
                  <Button type="submit" className="w-full sm:w-auto" disabled={busy || !impForm.supplierId}>
                    {busy ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        Saving...
                      </>
                    ) : (
                      "Register Import"
                    )}
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="exports" className="space-y-6">
          <DataTable
            data={exports}
            getRowKey={(r) => r.id}
            searchPlaceholder="Search export #, destination..."
            searchFilter={(r, q) =>
              r.shipment_number.toLowerCase().includes(q) ||
              r.destination_country.toLowerCase().includes(q)
            }
            emptyMessage="No export shipments recorded yet."
            columns={[
              { key: "num", header: "Shipment #", render: (r) => <span className="font-mono text-xs font-semibold">{r.shipment_number}</span> },
              { key: "dest", header: "Destination", render: (r) => `${r.destination_country} (${r.port_of_destination ?? "-"})` },
              { key: "inco", header: "Incoterm", render: (r) => r.incoterm },
              { key: "val", header: "Export Value (INR)", align: "right", render: (r) => <MoneyDisplay amount={r.export_value_base} /> },
              { key: "fr", header: "Freight+Ins", align: "right", render: (r) => <MoneyDisplay amount={Number(r.freight_base) + Number(r.insurance_base)} /> },
              { key: "pay", header: "Payment", render: (r) => <StatusBadge status={r.payment_status} /> },
              { key: "st", header: "Status", render: (r) => <StatusBadge status={r.status} /> },
            ]}
          />

          <Card>
            <CardHeader>
              <CardTitle>Register Export Shipment</CardTitle>
            </CardHeader>
            <CardContent>
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  setBusy(true);
                  const res = await createExportShipmentAction(expForm);
                  setBusy(false);
                  if (res.error) setFeedback({ type: "err", text: res.error });
                  else {
                    setFeedback({ type: "ok", text: `Export shipment ${expForm.shipmentNumber} registered.` });
                    router.refresh();
                  }
                }}
                className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 sm:gap-3"
              >
                <div className="space-y-1">
                  <Label className="text-xs">Shipment #</Label>
                  <Input required value={expForm.shipmentNumber} onChange={(e) => setExpForm({ ...expForm, shipmentNumber: e.target.value })} />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">Incoterm</Label>
                  <Select value={expForm.incoterm} onChange={(e) => setExpForm({ ...expForm, incoterm: e.target.value })}>
                    {INCOTERMS.map((i) => (
                      <option key={i.code} value={i.code}>{i.code}</option>
                    ))}
                  </Select>
                </div>
                <div className="col-span-2 space-y-1 sm:col-span-1">
                  <Label className="text-xs">International Customer</Label>
                  <Select required value={expForm.customerId} onChange={(e) => setExpForm({ ...expForm, customerId: e.target.value })}>
                    <option value="">Select Customer</option>
                    {customers.map((c) => (
                      <option key={c.id} value={c.id}>{c.name}</option>
                    ))}
                  </Select>
                </div>
                <div className="col-span-2 space-y-1 sm:col-span-1">
                  <Label className="text-xs">Destination Country</Label>
                  <Input required value={expForm.destinationCountry} onChange={(e) => setExpForm({ ...expForm, destinationCountry: e.target.value })} />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">Export Value ({expForm.currencyCode})</Label>
                  <Input type="number" step="0.01" inputMode="decimal" value={expForm.exportValueFc} onChange={(e) => setExpForm({ ...expForm, exportValueFc: e.target.value })} />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">FX Rate to INR</Label>
                  <div className="flex gap-1.5">
                    <Input type="number" step="0.000001" inputMode="decimal" className="min-w-0" value={expForm.exchangeRate} onChange={(e) => setExpForm({ ...expForm, exchangeRate: e.target.value })} />
                    <Button
                      type="button"
                      size="icon"
                      variant="outline"
                      className="shrink-0"
                      title="Fetch live FX rate to INR"
                      disabled={expForm.currencyCode === "INR" || fxLoadingKey === "exp"}
                      onClick={async () => {
                        setFxLoadingKey("exp");
                        const q = await fetchFxRateToInr(expForm.currencyCode, undefined, true);
                        setFxLoadingKey(null);
                        if (q.rate) setExpForm((prev) => ({ ...prev, exchangeRate: q.rate }));
                      }}
                    >
                      <RefreshCw className={`h-3.5 w-3.5 ${fxLoadingKey === "exp" ? "animate-spin" : ""}`} />
                    </Button>
                  </div>
                </div>
                <div className="col-span-2 space-y-1 sm:col-span-1">
                  <Label className="text-xs">Link Export Invoice</Label>
                  <Select value={expForm.salesInvoiceId} onChange={(e) => setExpForm({ ...expForm, salesInvoiceId: e.target.value })}>
                    <option value="">None</option>
                    {exportInvoices.map((i) => (
                      <option key={i.id} value={i.id}>{i.invoice_number}</option>
                    ))}
                  </Select>
                </div>
                <div className="col-span-2 flex items-end sm:col-span-1">
                  <Button type="submit" className="w-full sm:w-auto" disabled={busy || !expForm.customerId}>
                    {busy ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        Saving...
                      </>
                    ) : (
                      "Register Export"
                    )}
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="landed">
          <Card>
            <CardHeader>
              <CardTitle>Landed Cost Capitalization & Allocation</CardTitle>
              <CardDescription>
                Adds freight, customs duty, clearance, port, and transport charges to Inventory valuation without double-counting expenses
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  setBusy(true);
                  const res = await addImportShipmentCostAndAllocateAction(costForm);
                  setBusy(false);
                  if (res.error) setFeedback({ type: "err", text: res.error });
                  else {
                    setFeedback({ type: "ok", text: "Landed cost recorded and allocated to inventory valuation." });
                    router.refresh();
                  }
                }}
                className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 sm:gap-3"
              >
                <div className="col-span-2 space-y-1 sm:col-span-1">
                  <Label className="text-xs">Import Shipment</Label>
                  <Select required value={costForm.importShipmentId} onChange={(e) => setCostForm({ ...costForm, importShipmentId: e.target.value })}>
                    <option value="">Select Shipment</option>
                    {imports.map((i) => (
                      <option key={i.id} value={i.id}>{i.shipment_number} ({i.supplier_country})</option>
                    ))}
                  </Select>
                </div>
                <div className="col-span-2 space-y-1 sm:col-span-1">
                  <Label className="text-xs">Cost Component</Label>
                  <Select value={costForm.costType} onChange={(e) => setCostForm({ ...costForm, costType: e.target.value })}>
                    <option value="international_freight">International Freight</option>
                    <option value="insurance">Marine Insurance</option>
                    <option value="customs_duty">Customs Duty</option>
                    <option value="clearance_charges">CHA Clearance Charges</option>
                    <option value="port_charges">Port &amp; Terminal Handling</option>
                    <option value="local_transport">Local Inland Transport</option>
                  </Select>
                </div>
                <div className="col-span-2 space-y-1 sm:col-span-1">
                  <Label className="text-xs">Allocation Basis</Label>
                  <Select value={costForm.allocationMethod} onChange={(e) => setCostForm({ ...costForm, allocationMethod: e.target.value as AllocationMethod })}>
                    <option value="value">By Goods Value</option>
                    <option value="quantity">By Quantity</option>
                    <option value="weight">By Weight (kg)</option>
                    <option value="volume">By Volume (cbm)</option>
                  </Select>
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">Amount ({costForm.currencyCode})</Label>
                  <Input type="number" step="0.01" inputMode="decimal" required value={costForm.amountFc} onChange={(e) => setCostForm({ ...costForm, amountFc: e.target.value })} />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">FX Rate to INR</Label>
                  <Input type="number" step="0.000001" inputMode="decimal" value={costForm.exchangeRate} onChange={(e) => setCostForm({ ...costForm, exchangeRate: e.target.value })} />
                </div>
                <div className="col-span-2 flex items-end sm:col-span-1">
                  <Button type="submit" className="w-full sm:w-auto" disabled={busy || !costForm.importShipmentId}>
                    {busy ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        Allocating...
                      </>
                    ) : (
                      "Allocate & Capitalize Cost"
                    )}
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="fx" className="space-y-6">
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
            <Card className="lg:col-span-2">
              <CardHeader>
                <CardTitle>Historical Exchange Rates</CardTitle>
                <CardDescription>Historical rates are preserved immutably per transaction date</CardDescription>
              </CardHeader>
              <CardContent>
                <DataTable
                  data={rates}
                  getRowKey={(r) => r.id}
                  columns={[
                    { key: "pair", header: "Pair", render: (r) => `${r.from_currency} → ${r.to_currency}` },
                    { key: "rate", header: "Rate", align: "right", render: (r) => <span className="font-mono text-xs">{r.rate}</span> },
                    { key: "date", header: "Effective Date", render: (r) => r.effective_date },
                    { key: "src", header: "Source", render: (r) => <span className="uppercase text-xs">{r.source}</span> },
                  ]}
                />
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Record Exchange Rate</CardTitle>
              </CardHeader>
              <CardContent>
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    setBusy(true);
                    const res = await saveExchangeRateAction(fxForm);
                    setBusy(false);
                    if (res.error) setFeedback({ type: "err", text: res.error });
                    else {
                      setFeedback({ type: "ok", text: "Exchange rate saved." });
                      router.refresh();
                    }
                  }}
                  className="space-y-3"
                >
                  <div className="grid grid-cols-2 gap-2">
                    <div className="space-y-1">
                      <Label>From</Label>
                      <Select
                        value={fxForm.fromCurrency}
                        onChange={async (e) => {
                          const nextCurr = e.target.value;
                          setFxForm((prev) => ({ ...prev, fromCurrency: nextCurr }));
                          const q = await fetchFxRateToInr(nextCurr, fxForm.effectiveDate, true);
                          if (q.rate) setFxForm((prev) => ({ ...prev, fromCurrency: nextCurr, rate: q.rate }));
                        }}
                      >
                        {WORLD_CURRENCIES.filter((c) => c.code !== "INR").map((c) => (
                          <option key={c.code} value={c.code}>{c.code} — {c.name}</option>
                        ))}
                      </Select>
                    </div>
                    <div className="space-y-1">
                      <Label>To</Label>
                      <Input readOnly value={fxForm.toCurrency} />
                    </div>
                  </div>
                  <div className="space-y-1">
                    <Label>Rate (INR per 1 unit)</Label>
                    <div className="flex gap-1.5">
                      <Input type="number" step="0.000001" required value={fxForm.rate} onChange={(e) => setFxForm({ ...fxForm, rate: e.target.value })} />
                      <Button
                        type="button"
                        size="icon"
                        variant="outline"
                        title="Fetch live FX rate"
                        disabled={fxForm.fromCurrency === "INR" || fxLoadingKey === "fx"}
                        onClick={async () => {
                          setFxLoadingKey("fx");
                          const q = await fetchFxRateToInr(fxForm.fromCurrency, fxForm.effectiveDate, true);
                          setFxLoadingKey(null);
                          if (q.rate) setFxForm((prev) => ({ ...prev, rate: q.rate }));
                        }}
                      >
                        <RefreshCw className={`h-3.5 w-3.5 ${fxLoadingKey === "fx" ? "animate-spin" : ""}`} />
                      </Button>
                    </div>
                  </div>
                  <div className="space-y-1">
                    <Label>Effective Date</Label>
                    <Input type="date" required value={fxForm.effectiveDate} onChange={(e) => setFxForm({ ...fxForm, effectiveDate: e.target.value })} />
                  </div>
                  <Button type="submit" className="w-full" disabled={busy}>Save Rate</Button>
                </form>
              </CardContent>
            </Card>
          </div>
        </TabsContent>
      </Tabs>
    </div>
  );
}
