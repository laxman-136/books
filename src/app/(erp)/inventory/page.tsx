import { PageHeader } from "@/components/shared/page-header";
import { getErpContext } from "@/lib/services/auth-context";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import {
  InventoryClient,
  type StockBalanceRow,
  type StockMovementRow,
} from "@/components/modules/inventory-client";

export default async function InventoryPage() {
  const ctx = await getErpContext();
  const supabase = await createServerSupabaseClient();

  let balances: StockBalanceRow[] = [];
  let movements: StockMovementRow[] = [];
  let products: { id: string; sku: string; name: string; purchase_price: string }[] = [];
  let warehouses: { id: string; code: string; name: string }[] = [];

  if (ctx.organizationId && supabase) {
    const [balRes, movRes, prodRes, whRes] = await Promise.all([
      supabase
        .from("stock_balances")
        .select("product_id, warehouse_id, quantity_on_hand, total_value, weighted_avg_cost, last_movement_date")
        .eq("organization_id", ctx.organizationId),
      supabase
        .from("stock_movements")
        .select("id, movement_date, product_id, warehouse_id, movement_type, quantity_delta, unit_cost, total_cost, batch_number, notes")
        .eq("organization_id", ctx.organizationId)
        .order("movement_date", { ascending: false })
        .limit(100),
      supabase
        .from("products")
        .select("id, sku, name, purchase_price")
        .eq("organization_id", ctx.organizationId)
        .eq("is_active", true)
        .order("name"),
      supabase
        .from("warehouses")
        .select("id, code, name")
        .eq("organization_id", ctx.organizationId)
        .eq("is_active", true),
    ]);

    products = prodRes.data ?? [];
    warehouses = whRes.data ?? [];
    const pMap = new Map(products.map((p) => [p.id, p]));
    const wMap = new Map(warehouses.map((w) => [w.id, w]));

    balances = (balRes.data ?? []).map((b) => ({
      ...b,
      productName: pMap.get(b.product_id)?.name ?? "Product",
      sku: pMap.get(b.product_id)?.sku ?? "-",
      warehouseName: wMap.get(b.warehouse_id)?.name ?? "Warehouse",
    }));

    movements = (movRes.data ?? []).map((m) => ({
      ...m,
      productName: pMap.get(m.product_id)?.name ?? "Product",
      warehouseName: wMap.get(m.warehouse_id)?.name ?? "Warehouse",
    }));
  }

  return (
    <div>
      <PageHeader
        title="Inventory"
        description="Derived warehouse stock balances, Weighted Average Costing (WAC), batch tracking, and immutable stock ledger."
        breadcrumbs={[{ label: "Dashboard", href: "/dashboard" }, { label: "Inventory" }]}
      />
      <InventoryClient
        balances={balances}
        movements={movements}
        products={products}
        warehouses={warehouses}
      />
    </div>
  );
}
