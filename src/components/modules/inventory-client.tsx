"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { postStockAdjustmentAction } from "@/lib/services/operations-service";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { DataTable } from "@/components/shared/data-table";
import { MoneyDisplay } from "@/components/shared/money-display";

export interface StockBalanceRow {
  product_id: string;
  warehouse_id: string;
  quantity_on_hand: string;
  total_value: string;
  weighted_avg_cost: string;
  last_movement_date: string | null;
  productName: string;
  sku: string;
  warehouseName: string;
}

export interface StockMovementRow {
  id: string;
  movement_date: string;
  movement_type: string;
  quantity_delta: string;
  unit_cost: string;
  total_cost: string;
  batch_number: string | null;
  notes: string | null;
  productName: string;
  warehouseName: string;
}

export function InventoryClient({
  balances,
  movements,
  products,
  warehouses,
}: {
  balances: StockBalanceRow[];
  movements: StockMovementRow[];
  products: { id: string; sku: string; name: string; purchase_price: string }[];
  warehouses: { id: string; code: string; name: string }[];
}) {
  const router = useRouter();
  const [busy, setBusy] = React.useState(false);
  const [feedback, setFeedback] = React.useState<{ type: "ok" | "err"; text: string } | null>(null);

  const [form, setForm] = React.useState({
    movementDate: new Date().toISOString().slice(0, 10),
    productId: products[0]?.id ?? "",
    warehouseId: warehouses[0]?.id ?? "",
    adjustmentKind: "opening" as "opening" | "adjustment_in" | "adjustment_out",
    quantity: "100",
    unitCost: String(products[0]?.purchase_price ?? "0"),
    batchNumber: "",
    expiryDate: "",
    notes: "",
  });

  const handleAdjust = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setFeedback(null);
    const res = await postStockAdjustmentAction(form);
    setBusy(false);
    if (res.error) setFeedback({ type: "err", text: res.error });
    else {
      setFeedback({ type: "ok", text: "Stock movement & matching GL entry posted." });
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

      <Tabs defaultValue="valuation">
        <TabsList>
          <TabsTrigger value="valuation">Stock Valuation (WAC)</TabsTrigger>
          <TabsTrigger value="movements">Stock Ledger History</TabsTrigger>
          <TabsTrigger value="adjust">Opening Stock & Adjustments</TabsTrigger>
        </TabsList>

        <TabsContent value="valuation">
          <DataTable
            data={balances}
            getRowKey={(b) => `${b.product_id}-${b.warehouse_id}`}
            searchPlaceholder="Search SKU, product, warehouse..."
            searchFilter={(b, q) =>
              b.sku.toLowerCase().includes(q) ||
              b.productName.toLowerCase().includes(q) ||
              b.warehouseName.toLowerCase().includes(q)
            }
            emptyMessage="No stock balances derived yet. Record Opening Stock or a Purchase Bill."
            columns={[
              { key: "sku", header: "SKU", render: (b) => <span className="font-mono text-xs">{b.sku}</span> },
              { key: "prod", header: "Product", render: (b) => b.productName },
              { key: "wh", header: "Warehouse", render: (b) => b.warehouseName },
              { key: "qty", header: "On Hand", align: "right", render: (b) => <span className="tabular-nums">{Number(b.quantity_on_hand).toFixed(2)}</span> },
              { key: "wac", header: "WAC / Unit", align: "right", render: (b) => <MoneyDisplay amount={b.weighted_avg_cost} decimals={2} /> },
              { key: "val", header: "Valuation (INR)", align: "right", render: (b) => <MoneyDisplay amount={b.total_value} /> },
            ]}
          />
        </TabsContent>

        <TabsContent value="movements">
          <DataTable
            data={movements}
            getRowKey={(m) => m.id}
            searchPlaceholder="Search product, batch, type..."
            searchFilter={(m, q) =>
              m.productName.toLowerCase().includes(q) ||
              m.movement_type.toLowerCase().includes(q) ||
              (m.batch_number ?? "").toLowerCase().includes(q)
            }
            columns={[
              { key: "date", header: "Date", render: (m) => m.movement_date },
              { key: "type", header: "Movement", render: (m) => <span className="capitalize text-xs">{m.movement_type.replace(/_/g, " ")}</span> },
              { key: "prod", header: "Product", render: (m) => m.productName },
              { key: "wh", header: "Warehouse", render: (m) => m.warehouseName },
              { key: "batch", header: "Batch", render: (m) => m.batch_number || "-" },
              { key: "qty", header: "Qty Delta", align: "right", render: (m) => <span className="tabular-nums">{m.quantity_delta}</span> },
              { key: "val", header: "Cost Impact", align: "right", render: (m) => <MoneyDisplay amount={m.total_cost} /> },
            ]}
          />
        </TabsContent>

        <TabsContent value="adjust">
          <Card>
            <CardHeader>
              <CardTitle>Opening Stock & Inventory Adjustment</CardTitle>
              <CardDescription>
                Every movement posts atomically to both stock_movements and the Inventory GL account
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleAdjust} className="grid gap-3 sm:grid-cols-3">
                <div className="space-y-1">
                  <Label>Date</Label>
                  <Input type="date" required value={form.movementDate} onChange={(e) => setForm({ ...form, movementDate: e.target.value })} />
                </div>
                <div className="space-y-1">
                  <Label>Movement Kind</Label>
                  <Select value={form.adjustmentKind} onChange={(e) => setForm({ ...form, adjustmentKind: e.target.value as typeof form.adjustmentKind })}>
                    <option value="opening">Opening Stock</option>
                    <option value="adjustment_in">Stock Gain / Adjustment In</option>
                    <option value="adjustment_out">Shrinkage / Adjustment Out</option>
                  </Select>
                </div>
                <div className="space-y-1">
                  <Label>Warehouse</Label>
                  <Select value={form.warehouseId} onChange={(e) => setForm({ ...form, warehouseId: e.target.value })}>
                    {warehouses.map((w) => (
                      <option key={w.id} value={w.id}>{w.code} — {w.name}</option>
                    ))}
                  </Select>
                </div>
                <div className="space-y-1">
                  <Label>Product</Label>
                  <Select
                    value={form.productId}
                    onChange={(e) => {
                      const p = products.find((x) => x.id === e.target.value);
                      setForm({ ...form, productId: e.target.value, unitCost: String(p?.purchase_price ?? "0") });
                    }}
                  >
                    {products.map((p) => (
                      <option key={p.id} value={p.id}>{p.sku} — {p.name}</option>
                    ))}
                  </Select>
                </div>
                <div className="space-y-1">
                  <Label>Quantity</Label>
                  <Input type="number" step="0.01" required value={form.quantity} onChange={(e) => setForm({ ...form, quantity: e.target.value })} />
                </div>
                <div className="space-y-1">
                  <Label>Unit Cost (INR)</Label>
                  <Input type="number" step="0.01" required value={form.unitCost} onChange={(e) => setForm({ ...form, unitCost: e.target.value })} />
                </div>
                <div className="space-y-1">
                  <Label>Batch # (Optional)</Label>
                  <Input value={form.batchNumber} onChange={(e) => setForm({ ...form, batchNumber: e.target.value })} />
                </div>
                <div className="space-y-1">
                  <Label>Expiry Date (Optional)</Label>
                  <Input type="date" value={form.expiryDate} onChange={(e) => setForm({ ...form, expiryDate: e.target.value })} />
                </div>
                <div className="space-y-1">
                  <Label>Notes</Label>
                  <Input value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} placeholder="Reason / physical count ref" />
                </div>
                <div className="sm:col-span-3">
                  <Button type="submit" disabled={busy || !form.productId || !form.warehouseId}>
                    {busy ? "Posting..." : "Post Stock Movement"}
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
