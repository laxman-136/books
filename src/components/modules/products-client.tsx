"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Archive, FileSpreadsheet, Loader2, Pencil, RotateCcw, Trash2 } from "lucide-react";
import { productSchema } from "@/lib/validators/schemas";
import {
  createProductAction,
  deleteUnusedProductAction,
  toggleProductActiveAction,
  updateProductAction,
} from "@/lib/services/operations-service";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { DataTable } from "@/components/shared/data-table";
import { MoneyDisplay } from "@/components/shared/money-display";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { Badge } from "@/components/ui/badge";

export interface ProductRow {
  id: string;
  sku: string;
  name: string;
  product_type: string;
  hsn_sac_code: string | null;
  unit_id: string;
  default_tax_rate_id: string | null;
  purchase_price: string;
  sales_price: string;
  reorder_level: string;
  weight_kg: string | null;
  volume_cbm: string | null;
  track_inventory: boolean;
  track_batches: boolean;
  track_expiry: boolean;
  is_active: boolean;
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
  const formCardRef = React.useRef<HTMLDivElement>(null);
  const [busy, setBusy] = React.useState(false);
  const [archivingId, setArchivingId] = React.useState<string | null>(null);
  const [feedback, setFeedback] = React.useState<{ type: "ok" | "err"; text: string } | null>(null);
  const [showArchived, setShowArchived] = React.useState(false);
  const [editingId, setEditingId] = React.useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = React.useState<ProductRow | null>(null);

  const makeBlankForm = React.useCallback(
    () => ({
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
    }),
    [units, taxRates]
  );

  const [form, setForm] = React.useState(makeBlankForm);

  const filteredProducts = React.useMemo(
    () => products.filter((p) => (showArchived ? true : p.is_active !== false)),
    [products, showArchived]
  );

  const isService = form.productType === "service";

  const handleTypeChange = (nextType: string) => {
    const nextIsService = nextType === "service";
    const isDefaultSku = /^NG-(SKU|SRV)-\d{4}$/.test(form.sku);
    const pcsUnit = units.find((u) => u.code === "PCS");
    const kgUnit = units.find((u) => u.code === "KG");

    setForm({
      ...form,
      productType: nextType,
      sku: isDefaultSku
        ? `${nextIsService ? "NG-SRV" : "NG-SKU"}-${form.sku.slice(-4)}`
        : form.sku,
      unitId: nextIsService ? (pcsUnit?.id ?? form.unitId) : (kgUnit?.id ?? form.unitId),
      reorderLevel: nextIsService ? "0" : form.reorderLevel === "0" ? "50" : form.reorderLevel,
      weightKg: nextIsService ? "0" : form.weightKg === "0" ? "1" : form.weightKg,
      volumeCbm: nextIsService ? "0" : "0.01",
      trackInventory: !nextIsService,
      trackBatches: nextIsService ? false : form.trackBatches,
      trackExpiry: nextIsService ? false : form.trackExpiry,
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);

    const parsed = productSchema.safeParse(form);
    if (!parsed.success) {
      setFeedback({
        type: "err",
        text: parsed.error.issues[0]?.message ?? "Please check product field values.",
      });
      return;
    }

    setBusy(true);
    const res = editingId
      ? await updateProductAction(editingId, parsed.data)
      : await createProductAction(parsed.data);
    setBusy(false);

    if (res.error) setFeedback({ type: "err", text: res.error });
    else {
      setFeedback({
        type: "ok",
        text: `${isService ? "Service" : "Product"} "${parsed.data.name}" ${editingId ? "updated" : "saved"}.`,
      });
      setEditingId(null);
      setForm(makeBlankForm());
      router.refresh();
    }
  };

  const startEdit = (p: ProductRow) => {
    setFeedback(null);
    setEditingId(p.id);
    setForm({
      sku: p.sku,
      name: p.name,
      productType: p.product_type,
      hsnSacCode: p.hsn_sac_code ?? "",
      unitId: p.unit_id,
      defaultTaxRateId: p.default_tax_rate_id ?? taxRates[0]?.id ?? "",
      purchasePrice: String(Number(p.purchase_price)),
      salesPrice: String(Number(p.sales_price)),
      reorderLevel: String(Number(p.reorder_level)),
      weightKg: String(Number(p.weight_kg ?? 0)),
      volumeCbm: String(Number(p.volume_cbm ?? 0)),
      trackInventory: p.track_inventory,
      trackBatches: p.track_batches,
      trackExpiry: p.track_expiry,
    });
    formCardRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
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
              data={filteredProducts}
              getRowKey={(p) => p.id}
              searchPlaceholder="Search SKU, product name, HSN..."
              searchFilter={(p, q) =>
                p.sku.toLowerCase().includes(q) ||
                p.name.toLowerCase().includes(q) ||
                (p.hsn_sac_code ?? "").toLowerCase().includes(q)
              }
              toolbarExtra={
                <Button
                  type="button"
                  size="sm"
                  variant={showArchived ? "default" : "outline"}
                  onClick={() => setShowArchived((v) => !v)}
                >
                  {showArchived ? "Showing Archived" : "Show Archived"}
                </Button>
              }
              columns={[
                { key: "sku", header: "SKU", render: (p) => <span className="font-mono text-xs">{p.sku}</span> },
                {
                  key: "name",
                  header: "Product",
                  sortable: true,
                  sortValue: (p) => p.name,
                  render: (p) => (
                    <div className="flex items-center gap-2">
                      <span className={!p.is_active ? "line-through text-[var(--text-muted)]" : ""}>
                        {p.name}
                      </span>
                      {!p.is_active ? <Badge variant="secondary">Archived</Badge> : null}
                    </div>
                  ),
                },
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
                {
                  key: "actions",
                  header: "Actions",
                  align: "right",
                  render: (p) => (
                    <div className="flex justify-end gap-1">
                      <Button
                        size="icon"
                        variant="ghost"
                        title="Edit Product / Service"
                        disabled={busy}
                        onClick={() => startEdit(p)}
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </Button>
                      <Button
                        size="icon"
                        variant="ghost"
                        title={p.is_active ? "Archive / Deactivate" : "Reactivate"}
                        disabled={busy || archivingId === p.id}
                        onClick={async () => {
                          setArchivingId(p.id);
                          setFeedback(null);
                          const res = await toggleProductActiveAction(p.id, !p.is_active);
                          setArchivingId(null);
                          if (res.error) setFeedback({ type: "err", text: res.error });
                          else {
                            setFeedback({
                              type: "ok",
                              text: p.is_active
                                ? `"${p.name}" archived.`
                                : `"${p.name}" reactivated.`,
                            });
                            React.startTransition(() => router.refresh());
                          }
                        }}
                      >
                        {archivingId === p.id ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : p.is_active ? (
                          <Archive className="h-3.5 w-3.5" />
                        ) : (
                          <RotateCcw className="h-3.5 w-3.5" />
                        )}
                      </Button>
                      <Button
                        size="icon"
                        variant="ghost"
                        title="Delete Unused Product"
                        disabled={busy}
                        onClick={() => setDeleteTarget(p)}
                      >
                        <Trash2 className="h-3.5 w-3.5 text-[var(--status-danger)]" />
                      </Button>
                    </div>
                  ),
                },
              ]}
            />
          </CardContent>
        </Card>

        <Card
          ref={formCardRef}
          className={editingId ? "ring-2 ring-[var(--brand-gold)]/50" : undefined}
        >
          <CardHeader className="flex flex-row items-center justify-between space-y-0">
            <CardTitle>
              {editingId
                ? isService
                  ? "Edit Service"
                  : "Edit Product"
                : isService
                  ? "Add Service"
                  : "Add Product"}
            </CardTitle>
            {editingId ? (
              <Button
                type="button"
                size="sm"
                variant="ghost"
                onClick={() => {
                  setEditingId(null);
                  setForm(makeBlankForm());
                }}
              >
                Cancel
              </Button>
            ) : null}
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSubmit} className="space-y-3">
              <div className="grid grid-cols-2 gap-2.5">
                <div className="min-w-0 space-y-1">
                  <Label className="text-xs">{isService ? "Service Code *" : "SKU *"}</Label>
                  <Input
                    required
                    maxLength={64}
                    value={form.sku}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        sku: e.target.value.toUpperCase().replace(/[^A-Z0-9_-]/g, ""),
                      })
                    }
                  />
                </div>
                <div className="min-w-0 space-y-1">
                  <Label className="text-xs">Type</Label>
                  <Select
                    value={form.productType}
                    onChange={(e) => handleTypeChange(e.target.value)}
                  >
                    <option value="goods">Goods</option>
                    <option value="service">Service</option>
                  </Select>
                </div>
              </div>
              <div className="space-y-1">
                <Label className="text-xs">{isService ? "Service Name *" : "Product Name *"}</Label>
                <Input
                  required
                  maxLength={160}
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  placeholder={
                    isService
                      ? "e.g. CHA Customs Clearance & Phytosanitary"
                      : "e.g. Alleppey Green Cardamom 8mm"
                  }
                />
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <div className="min-w-0 space-y-1">
                  <Label className="text-xs">{isService ? "SAC (4–8 digits)" : "HSN (4–8 digits)"}</Label>
                  <Input
                    maxLength={8}
                    inputMode="numeric"
                    value={form.hsnSacCode}
                    onChange={(e) =>
                      setForm({ ...form, hsnSacCode: e.target.value.replace(/[^0-9]/g, "") })
                    }
                    placeholder={isService ? "996719" : "090831"}
                  />
                </div>
                <div className="min-w-0 space-y-1">
                  <Label className="text-xs">Unit *</Label>
                  <Select required value={form.unitId} onChange={(e) => setForm({ ...form, unitId: e.target.value })}>
                    {units.map((u) => (
                      <option key={u.id} value={u.id}>
                        {u.code} — {u.name}
                      </option>
                    ))}
                  </Select>
                </div>
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Default GST Rate</Label>
                <Select value={form.defaultTaxRateId} onChange={(e) => setForm({ ...form, defaultTaxRateId: e.target.value })}>
                  {taxRates.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name}
                    </option>
                  ))}
                </Select>
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <div className="min-w-0 space-y-1">
                  <Label className="text-xs">{isService ? "Cost Rate" : "Purchase Price"}</Label>
                  <Input type="number" min="0" step="0.01" inputMode="decimal" value={form.purchasePrice} onChange={(e) => setForm({ ...form, purchasePrice: e.target.value })} />
                </div>
                <div className="min-w-0 space-y-1">
                  <Label className="text-xs">{isService ? "Billing Rate" : "Sales Price"}</Label>
                  <Input type="number" min="0" step="0.01" inputMode="decimal" value={form.salesPrice} onChange={(e) => setForm({ ...form, salesPrice: e.target.value })} />
                </div>
              </div>
              {!isService ? (
                <>
                  <div className="grid grid-cols-2 gap-2.5">
                    <div className="min-w-0 space-y-1">
                      <Label className="text-xs">Reorder Level</Label>
                      <Input type="number" min="0" step="0.01" inputMode="decimal" value={form.reorderLevel} onChange={(e) => setForm({ ...form, reorderLevel: e.target.value })} />
                    </div>
                    <div className="min-w-0 space-y-1">
                      <Label className="text-xs">Weight (kg/unit)</Label>
                      <Input type="number" min="0" step="0.01" inputMode="decimal" value={form.weightKg} onChange={(e) => setForm({ ...form, weightKg: e.target.value })} />
                    </div>
                  </div>
                  <div className="flex items-center justify-between pt-1">
                    <Label>Track Inventory</Label>
                    <Switch
                      checked={form.trackInventory}
                      onCheckedChange={(v) => setForm({ ...form, trackInventory: v })}
                    />
                  </div>
                  <div className="flex items-center justify-between">
                    <Label>Batch Tracking</Label>
                    <Switch
                      checked={form.trackBatches}
                      onCheckedChange={(v) => setForm({ ...form, trackBatches: v })}
                    />
                  </div>
                  <div className="flex items-center justify-between">
                    <Label>Expiry Tracking</Label>
                    <Switch
                      checked={form.trackExpiry}
                      onCheckedChange={(v) => setForm({ ...form, trackExpiry: v })}
                    />
                  </div>
                </>
              ) : (
                <p className="rounded-md bg-[var(--bg-subtle)] px-3 py-2 text-xs text-[var(--text-secondary)]">
                  Services are non-inventory items (no stock, weight, batch, or expiry tracking).
                </p>
              )}
              <Button type="submit" className="w-full" disabled={busy || units.length === 0}>
                {busy
                  ? "Saving..."
                  : editingId
                    ? "Save Changes"
                    : isService
                      ? "Save Service"
                      : "Save Product"}
              </Button>
            </form>
          </CardContent>
        </Card>
      </div>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => !open && setDeleteTarget(null)}
        title={`Delete ${deleteTarget?.product_type === "service" ? "Service" : "Product"} "${deleteTarget?.name ?? ""}"?`}
        description="Permanent deletion is only allowed when there are zero stock movements, invoices, or purchase bills referencing this item. Otherwise, use Archive to preserve your history."
        confirmLabel="Delete Permanently"
        confirmTextMatch={deleteTarget?.name}
        destructive
        loading={busy}
        onConfirm={async () => {
          if (!deleteTarget) return;
          setBusy(true);
          setFeedback(null);
          const res = await deleteUnusedProductAction(deleteTarget.id);
          setBusy(false);
          setDeleteTarget(null);
          if (res.error) setFeedback({ type: "err", text: res.error });
          else {
            setFeedback({ type: "ok", text: `Unused item "${deleteTarget.name}" deleted.` });
            router.refresh();
          }
        }}
      />
    </div>
  );
}
