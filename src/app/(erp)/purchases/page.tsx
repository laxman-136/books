import { PageHeader } from "@/components/shared/page-header";
import { getErpContext } from "@/lib/services/auth-context";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { PurchasesClient, type PurchaseBillRow } from "@/components/modules/purchases-client";

export default async function PurchasesPage({
  searchParams,
}: {
  searchParams?: Promise<{ tab?: string }>;
}) {
  const sp = searchParams ? await searchParams : {};
  const initialTab = sp.tab === "create" ? "create" : "list";
  const ctx = await getErpContext();
  const supabase = await createServerSupabaseClient();

  let bills: PurchaseBillRow[] = [];
  let suppliers: { id: string; name: string }[] = [];
  let products: { id: string; sku: string; name: string; hsn_sac_code: string | null; purchase_price: string }[] = [];
  let warehouses: { id: string; code: string; name: string }[] = [];

  if (ctx.organizationId && supabase) {
    const [b, s, p, w] = await Promise.all([
      supabase
        .from("purchase_bills")
        .select("id, bill_number, supplier_invoice_number, bill_date, currency_code, total_base, paid_base, status, is_import, parties(name)")
        .eq("organization_id", ctx.organizationId)
        .order("bill_date", { ascending: false }),
      supabase
        .from("parties")
        .select("id, name")
        .eq("organization_id", ctx.organizationId)
        .eq("is_active", true)
        .in("party_type", ["supplier", "both"])
        .order("name"),
      supabase
        .from("products")
        .select("id, sku, name, hsn_sac_code, purchase_price")
        .eq("organization_id", ctx.organizationId)
        .eq("is_active", true)
        .order("name"),
      supabase
        .from("warehouses")
        .select("id, code, name")
        .eq("organization_id", ctx.organizationId)
        .eq("is_active", true),
    ]);

    bills = (b.data ?? []) as PurchaseBillRow[];
    suppliers = s.data ?? [];
    products = p.data ?? [];
    warehouses = w.data ?? [];
  }

  return (
    <div>
      <PageHeader
        title="Purchases"
        description="Domestic & import supplier bills, inward stock posting, and input GST."
        breadcrumbs={[{ label: "Dashboard", href: "/dashboard" }, { label: "Purchases" }]}
      />
      <PurchasesClient
        initialTab={initialTab}
        bills={bills}
        suppliers={suppliers}
        products={products}
        warehouses={warehouses}
      />
    </div>
  );
}
