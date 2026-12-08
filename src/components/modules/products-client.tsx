"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { FileSpreadsheet } from "lucide-react";
import { createProductAction } from "@/lib/services/operations-service";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { DataTable } from "@/components/shared/data-table";
import { MoneyDisplay } from "@/components/shared/money-display";

export interface ProductRow {
  id: string;
  sku: string;
  name: string;
  product_type: string;
  hsn_sac_code: string | null;
  purchase_price: string;
  sales_price: string;
  reorder_level: string;
  track_inventory: boolean;
  units?: { code: string } | { code: string }[] | null;
}

export function ProductsClient({
  products,
  units,
  taxRates,
}: {
  products: ProductRow[];
  units: { id: string; code: string; name: string }[];
  taxRates: { id: string; code: string; name: string }[];
}) {
  const router = useRouter();
  const [busy, setBusy] = React.useState(false);
  const [feedback, setFeedback] = React.useState<{ type: "ok" | "err"; text: string } | null>(null);

  const [form, setForm] = React.useState({
    sku: `NG-SKU-${Date.now().toString().slice(-4)}`,
    name: "",
    productType: "goods",
    hsnSacCode: "",
    unitId: units[0]?.id ?? "",
    defaultTaxRateId: taxRates[0]?.id ?? "",
    purchasePrice: "0",
    salesPrice: "0",
    reorderLevel: "50",
    weightKg: "1",
    volumeCbm: "0.01",
    trackInventory: true,
    trackBatches: false,
    trackExpiry: false,
  });

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setFeedback(null);
    const res = await createProductAction(form);
    setBusy(false);
    if (res.error) setFeedback({ type: "err", text: res.error });
    else {
      setFeedback({ type: "ok", text: `Product "${form.name}" created.` });
      setForm({ ...form, sku: `NG-SKU-${Date.now().toString().slice(-4)}`, name: "", hsnSacCode: "" });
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

      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <FileSpreadsheet className="h-4 w-4 text-[var(--brand-gold)]" />
              Product & Commodity Catalog
            </CardTitle>
            <CardDescription>
              Spices, agricultural commodities, food products, vegetables, and handicrafts
            </CardDescription>
          </CardHeader>
          <CardContent>
            <DataTable
              data={products}
              getRowKey={(p) => p.id}
              searchPlaceholder="Search SKU, product name, HSN..."
              searchFilter={(p, q) =>
                p.sku.toLowerCase().includes(q) ||
                p.name.toLowerCase().includes(q) ||
                (p.hsn_sac_code ?? "").toLowerCase().includes(q)
              }
              columns={[
                { key: "sku", header: "SKU", render: (p) => <span className="font-mono text-xs">{p.sku}</span> },
                { key: "name", header: "Product", sortable: true, sortValue: (p) => p.name, render: (p) => p.name },
                { key: "hsn", header: "HSN/SAC", render: (p) => <span className="font-mono text-xs">{p.hsn_sac_code || "-"}</span> },
                {
                  key: "unit",
                  header: "Unit",
                  render: (p) => {
                    const u = Array.isArray(p.units) ? p.units[0] : p.units;
                    return <span className="text-xs">{u?.code ?? "-"}</span>;
                  },
                },
                { key: "pp", header: "Buy Rate", align: "right", render: (p) => <MoneyDisplay amount={p.purchase_price} className="text-xs" /> },
                { key: "sp", header: "Sell Rate", align: "right", render: (p) => <MoneyDisplay amount={p.sales_price} className="text-xs" /> },
              ]}
            />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Add Product</CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleCreate} className="space-y-3">
              <div className="grid grid-cols-2 gap-2">
                <div className="space-y-1">
                  <Label>SKU</Label>
                  <Input required value={form.sku} onChange={(e) => setForm({ ...form, sku: e.target.value })} />
                </div>
                <div className="space-y-1">
                  <Label>Type</Label>
                  <Select value={form.productType} onChange={(e) => setForm({ ...form, productType: e.target.value })}>
                    <option value="goods">Goods</option>
                    <option value="service">Service</option>
                  </Select>
                </div>
              </div>
              <div className="space-y-1">
                <Label>Product Name</Label>
                <Input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="e.g. Alleppey Green Cardamom 8mm" />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div className="space-y-1">
                  <Label>HSN / SAC</Label>
                  <Input value={form.hsnSacCode} onChange={(e) => setForm({ ...form, hsnSacCode: e.target.value })} placeholder="090831" />
                </div>
                <div className="space-y-1">
                  <Label>Unit</Label>
                  <Select required value={form.unitId} onChange={(e) => setForm({ ...form, unitId: e.target.value })}>
                    {units.map((u) => (
                      <option key={u.id} value={u.id}>
                        {u.code} — {u.name}
                      </option>
                    ))}
                  </Select>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div className="space-y-1">
                  <Label>Default Purchase Price</Label>
                  <Input type="number" step="0.01" value={form.purchasePrice} onChange={(e) => setForm({ ...form, purchasePrice: e.target.value })} />
                </div>
                <div className="space-y-1">
                  <Label>Default Sales Price</Label>
                  <Input type="number" step="0.01" value={form.salesPrice} onChange={(e) => setForm({ ...form, salesPrice: e.target.value })} />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div className="space-y-1">
                  <Label>Reorder Level</Label>
                  <Input type="number" step="0.01" value={form.reorderLevel} onChange={(e) => setForm({ ...form, reorderLevel: e.target.value })} />
                </div>
                <div className="space-y-1">
                  <Label>Weight (kg/unit)</Label>
                  <Input type="number" step="0.01" value={form.weightKg} onChange={(e) => setForm({ ...form, weightKg: e.target.value })} />
                </div>
              </div>
              <div className="flex items-center justify-between pt-1">
                <Label>Track Inventory</Label>
                <Switch checked={form.trackInventory} onCheckedChange={(v) => setForm({ ...form, trackInventory: v })} />
              </div>
              <div className="flex items-center justify-between">
                <Label>Batch Tracking</Label>
                <Switch checked={form.trackBatches} onCheckedChange={(v) => setForm({ ...form, trackBatches: v })} />
              </div>
              <Button type="submit" className="w-full" disabled={busy || units.length === 0}>
                {busy ? "Saving..." : "Save Product"}
              </Button>
            </form>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
