import { PageHeader } from "@/components/shared/page-header";
import { getErpContext } from "@/lib/services/auth-context";
import { fetchOrganizationAccounts } from "@/lib/services/erp-data";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { SalesClient, type SalesInvoiceRow } from "@/components/modules/sales-client";

export default async function SalesPage({
  searchParams,
}: {
  searchParams?: Promise<{ tab?: string }>;
}) {
  const sp = searchParams ? await searchParams : {};
  const initialTab =
    sp.tab === "create" || sp.tab === "receipts" ? sp.tab : "list";
  const ctx = await getErpContext();
  const supabase = await createServerSupabaseClient();

  let invoices: SalesInvoiceRow[] = [];
  let customers: { id: string; name: string; state_code: string | null; currency_code: string }[] = [];
  let products: { id: string; sku: string; name: string; hsn_sac_code: string | null; sales_price: string }[] = [];
  let warehouses: { id: string; code: string; name: string }[] = [];
  let bankAccounts: Awaited<ReturnType<typeof fetchOrganizationAccounts>> = [];
  let companyStateCode = "27";

  if (ctx.organizationId && supabase) {
    const [invRes, partyRes, prodRes, whRes, compRes, accs] = await Promise.all([
      supabase
        .from("sales_invoices")
        .select("id, invoice_number, document_type, invoice_date, due_date, currency_code, total_fc, total_base, paid_base, status, is_export, parties(name)")
        .eq("organization_id", ctx.organizationId)
        .order("invoice_date", { ascending: false }),
      supabase
        .from("parties")
        .select("id, name, state_code, currency_code")
        .eq("organization_id", ctx.organizationId)
        .eq("is_active", true)
        .in("party_type", ["customer", "both"])
        .order("name"),
      supabase
        .from("products")
        .select("id, sku, name, hsn_sac_code, sales_price")
        .eq("organization_id", ctx.organizationId)
        .eq("is_active", true)
        .order("name"),
      supabase
        .from("warehouses")
        .select("id, code, name")
        .eq("organization_id", ctx.organizationId)
        .eq("is_active", true),
      supabase
        .from("company_settings")
        .select("state_code")
        .eq("organization_id", ctx.organizationId)
        .single(),
      fetchOrganizationAccounts(ctx.organizationId),
    ]);

    invoices = (invRes.data ?? []) as SalesInvoiceRow[];
    customers = partyRes.data ?? [];
    products = prodRes.data ?? [];
    warehouses = whRes.data ?? [];
    companyStateCode = compRes.data?.state_code ?? "27";
    bankAccounts = accs.filter((a) => a.isBankOrCash);
  }

  return (
    <div>
      <PageHeader
        title="Sales"
        description="Tax invoices, export invoices, credit notes, customer receipts, and payment allocations."
        breadcrumbs={[{ label: "Dashboard", href: "/dashboard" }, { label: "Sales" }]}
      />
      <SalesClient
        initialTab={initialTab}
        invoices={invoices}
        customers={customers}
        products={products}
        warehouses={warehouses}
        bankAccounts={bankAccounts}
        companyStateCode={companyStateCode}
      />
    </div>
  );
}
