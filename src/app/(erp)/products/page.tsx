import { PageHeader } from "@/components/shared/page-header";
import { getErpContext } from "@/lib/services/auth-context";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { ProductsClient, type ProductRow } from "@/components/modules/products-client";

export default async function ProductsPage() {
  const ctx = await getErpContext();
  const supabase = await createServerSupabaseClient();

  let products: ProductRow[] = [];
  let units: { id: string; code: string; name: string }[] = [];
  let taxRates: { id: string; code: string; name: string }[] = [];

  if (ctx.organizationId && supabase) {
    const [p, u, t] = await Promise.all([
      supabase
        .from("products")
        .select("id, sku, name, product_type, hsn_sac_code, unit_id, default_tax_rate_id, purchase_price, sales_price, reorder_level, weight_kg, volume_cbm, track_inventory, track_batches, track_expiry, is_active, units(code)")
        .eq("organization_id", ctx.organizationId)
        .order("name"),
      supabase.from("units").select("id, code, name").eq("organization_id", ctx.organizationId),
      supabase.from("tax_rates").select("id, code, name").eq("organization_id", ctx.organizationId),
    ]);
    products = (p.data ?? []) as ProductRow[];
    units = u.data ?? [];
    taxRates = t.data ?? [];
  }

  return (
    <div>
      <PageHeader
        title="Products"
        description="Commodity master, SKUs, HSN/SAC codes, units of measure, and inventory costing defaults."
        breadcrumbs={[{ label: "Dashboard", href: "/dashboard" }, { label: "Products" }]}
      />
      <ProductsClient products={products} units={units} taxRates={taxRates} />
    </div>
  );
}
