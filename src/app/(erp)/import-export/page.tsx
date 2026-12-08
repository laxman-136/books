import { PageHeader } from "@/components/shared/page-header";
import { getErpContext } from "@/lib/services/auth-context";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import {
  ImportExportClient,
  type ExchangeRateRow,
  type ExportShipmentRow,
  type ImportShipmentRow,
} from "@/components/modules/import-export-client";

export default async function ImportExportPage() {
  const ctx = await getErpContext();
  const supabase = await createServerSupabaseClient();

  let imports: ImportShipmentRow[] = [];
  let exports: ExportShipmentRow[] = [];
  let rates: ExchangeRateRow[] = [];
  let suppliers: { id: string; name: string }[] = [];
  let customers: { id: string; name: string }[] = [];
  let importBills: { id: string; bill_number: string }[] = [];
  let exportInvoices: { id: string; invoice_number: string }[] = [];

  if (ctx.organizationId && supabase) {
    const [imp, exp, fx, sup, cust, bills, invs] = await Promise.all([
      supabase
        .from("import_shipments")
        .select("id, shipment_number, supplier_country, incoterm, currency_code, exchange_rate, port_of_loading, port_of_destination, status, goods_value_base, total_landed_costs_base")
        .eq("organization_id", ctx.organizationId)
        .order("created_at", { ascending: false }),
      supabase
        .from("export_shipments")
        .select("id, shipment_number, destination_country, incoterm, currency_code, exchange_rate, port_of_loading, port_of_destination, status, payment_status, export_value_base, freight_base, insurance_base")
        .eq("organization_id", ctx.organizationId)
        .order("created_at", { ascending: false }),
      supabase
        .from("exchange_rates")
        .select("id, from_currency, to_currency, rate, effective_date, source")
        .eq("organization_id", ctx.organizationId)
        .order("effective_date", { ascending: false }),
      supabase
        .from("parties")
        .select("id, name")
        .eq("organization_id", ctx.organizationId)
        .eq("is_active", true)
        .in("party_type", ["supplier", "both"]),
      supabase
        .from("parties")
        .select("id, name")
        .eq("organization_id", ctx.organizationId)
        .eq("is_active", true)
        .in("party_type", ["customer", "both"]),
      supabase
        .from("purchase_bills")
        .select("id, bill_number")
        .eq("organization_id", ctx.organizationId)
        .eq("status", "posted"),
      supabase
        .from("sales_invoices")
        .select("id, invoice_number")
        .eq("organization_id", ctx.organizationId)
        .eq("status", "posted"),
    ]);

    imports = (imp.data ?? []) as ImportShipmentRow[];
    exports = (exp.data ?? []) as ExportShipmentRow[];
    rates = (fx.data ?? []) as ExchangeRateRow[];
    suppliers = sup.data ?? [];
    customers = cust.data ?? [];
    importBills = bills.data ?? [];
    exportInvoices = invs.data ?? [];
  }

  return (
    <div>
      <PageHeader
        title="Import & Export"
        description="International shipments, Incoterms, landed cost capitalization, and multi-currency FX rates."
        breadcrumbs={[{ label: "Dashboard", href: "/dashboard" }, { label: "Import & Export" }]}
      />
      <ImportExportClient
        imports={imports}
        exports={exports}
        rates={rates}
        suppliers={suppliers}
        customers={customers}
        importBills={importBills}
        exportInvoices={exportInvoices}
      />
    </div>
  );
}
