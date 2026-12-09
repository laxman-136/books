import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { getErpContext, getSignedLogoUrl } from "@/lib/services/auth-context";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { Button } from "@/components/ui/button";
import { MoneyDisplay } from "@/components/shared/money-display";
import { PrintButton } from "@/components/shared/print-button";

export default async function SalesInvoiceDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const ctx = await getErpContext();
  const supabase = await createServerSupabaseClient();
  if (!ctx.organizationId || !supabase) notFound();

  const [{ data: invoice }, { data: company }] = await Promise.all([
    supabase
      .from("sales_invoices")
      .select("*, parties(name, company_name, gstin, country), sales_invoice_items(*)")
      .eq("id", id)
      .eq("organization_id", ctx.organizationId)
      .single(),
    supabase
      .from("company_settings")
      .select("*")
      .eq("organization_id", ctx.organizationId)
      .single(),
  ]);

  if (!invoice) notFound();
  const party = Array.isArray(invoice.parties) ? invoice.parties[0] : invoice.parties;
  const logoUrl = await getSignedLogoUrl(company?.logo_object_key);

  return (
    <div className="space-y-4">
      <div className="no-print flex items-center justify-between">
        <Button variant="outline" size="sm" asChild>
          <Link href="/sales">
            <ArrowLeft className="h-4 w-4" /> Back to Sales
          </Link>
        </Button>
        <PrintButton label="Print / Save PDF Invoice" />
      </div>

      {/* Printable NAGATERRA Branded Invoice */}
      <div className="mx-auto max-w-4xl rounded-lg border border-[var(--border-default)] bg-white p-4 text-[#102B24] shadow-sm sm:p-8">
        <div className="flex flex-col gap-4 border-b-2 border-[#173D32] pb-6 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <div className="inline-flex items-center gap-3">
              {logoUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={logoUrl}
                  alt={company?.company_name ?? "NAGATERRA"}
                  className="h-11 w-auto max-w-[140px] object-contain"
                />
              ) : (
                <div className="flex h-9 w-9 items-center justify-center rounded bg-[#173D32] text-[#C6A66B] font-bold">
                  NT
                </div>
              )}
              <div>
                <h1 className="text-xl font-bold tracking-wider">{company?.company_name ?? "NAGATERRA"}</h1>
                <p className="text-xs text-[#52615C]">{company?.trade_name ?? "NAGATERRA GLOBAL TRADE"}</p>
              </div>
            </div>
            <div className="mt-3 text-xs text-[#52615C] space-y-0.5">
              {company?.address_line1 ? <div>{company.address_line1}, {company.city}</div> : null}
              {company?.gstin ? <div>GSTIN: {company.gstin} · State: {company.state_code}</div> : null}
              {company?.iec_code ? <div>IEC: {company.iec_code}</div> : null}
              <div>{company?.website ?? "https://www.nagaterraglobaltrade.com"}</div>
            </div>
          </div>

          <div className="text-left sm:text-right">
            <div className="text-xs font-semibold uppercase tracking-[0.2em] text-[#C6A66B]">
              {invoice.is_export ? "EXPORT INVOICE" : "TAX INVOICE"}
            </div>
            <div className="mt-1 font-mono text-lg font-bold">{invoice.invoice_number}</div>
            <div className="mt-2 text-xs text-[#52615C]">
              <div>Date: {invoice.invoice_date}</div>
              {invoice.due_date ? <div>Due: {invoice.due_date}</div> : null}
              <div>Currency: {invoice.currency_code} (Rate: {invoice.exchange_rate})</div>
            </div>
          </div>
        </div>

        <div className="my-6 grid grid-cols-1 gap-4 text-xs sm:grid-cols-2">
          <div className="rounded border border-[#E2DDD0] bg-[#F8F6EF] p-3">
            <div className="font-semibold uppercase text-[#52615C]">Bill To</div>
            <div className="mt-1 text-sm font-semibold">{party?.name}</div>
            {party?.company_name ? <div>{party.company_name}</div> : null}
            <div>GSTIN: {invoice.customer_gstin || party?.gstin || "Unregistered / Export"}</div>
            <div>Country: {party?.country ?? "India"} · POS State: {invoice.place_of_supply_state}</div>
          </div>
          <div className="rounded border border-[#E2DDD0] bg-[#F8F6EF] p-3">
            <div className="font-semibold uppercase text-[#52615C]">Bank Settlement Details</div>
            <div className="mt-1">Bank: {company?.bank_name || "Configure in Settings"}</div>
            <div>A/C: {company?.bank_account_number || "-"}</div>
            <div>IFSC: {company?.bank_ifsc || "-"} · SWIFT: {company?.bank_swift || "-"}</div>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[600px] border-collapse text-xs">
            <thead>
              <tr className="bg-[#173D32] text-white">
                <th className="p-2 text-left">#</th>
                <th className="p-2 text-left">Description</th>
                <th className="p-2 text-left">HSN/SAC</th>
                <th className="p-2 text-right">Qty</th>
                <th className="p-2 text-right">Rate ({invoice.currency_code})</th>
                <th className="p-2 text-right">GST %</th>
                <th className="p-2 text-right">Total (INR)</th>
              </tr>
            </thead>
            <tbody>
              {(invoice.sales_invoice_items ?? []).map((item: Record<string, unknown>, idx: number) => (
                <tr key={String(item.id)} className="border-b border-[#E2DDD0]">
                  <td className="p-2">{idx + 1}</td>
                  <td className="p-2 font-medium">{String(item.description)}</td>
                  <td className="p-2 font-mono">{String(item.hsn_sac_code ?? "-")}</td>
                  <td className="p-2 text-right">{String(item.quantity)} {String(item.unit_code)}</td>
                  <td className="p-2 text-right">{Number(item.rate_fc).toFixed(2)}</td>
                  <td className="p-2 text-right">{Number(item.gst_rate_percent)}%</td>
                  <td className="p-2 text-right"><MoneyDisplay amount={String(item.line_total_base)} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="mt-6 flex justify-end">
          <div className="w-full space-y-1.5 text-xs sm:w-72">
            <div className="flex justify-between">
              <span>CGST (INR)</span>
              <MoneyDisplay amount={invoice.cgst_base} />
            </div>
            <div className="flex justify-between">
              <span>SGST (INR)</span>
              <MoneyDisplay amount={invoice.sgst_base} />
            </div>
            <div className="flex justify-between">
              <span>IGST (INR)</span>
              <MoneyDisplay amount={invoice.igst_base} />
            </div>
            <div className="flex justify-between border-t-2 border-[#173D32] pt-2 text-sm font-bold">
              <span>Grand Total (INR)</span>
              <MoneyDisplay amount={invoice.total_base} />
            </div>
          </div>
        </div>

        <div className="mt-10 border-t border-[#E2DDD0] pt-4 text-center text-xs text-[#52615C]">
          {company?.invoice_footer || "Thank you for trading with NAGATERRA."}
        </div>
      </div>
    </div>
  );
}
