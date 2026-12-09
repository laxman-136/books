import { Download } from "lucide-react";
import { PageHeader } from "@/components/shared/page-header";
import { getErpContext } from "@/lib/services/auth-context";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { buildGstr3bSummary, type TaxTransactionRecord } from "@/lib/gst/engine";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { MoneyDisplay } from "@/components/shared/money-display";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

export default async function GstPage() {
  const ctx = await getErpContext();
  const supabase = await createServerSupabaseClient();

  let txns: {
    id: string;
    transaction_date: string;
    document_number: string;
    supply_direction: "output" | "input";
    supply_category: TaxTransactionRecord["supplyCategory"];
    party_gstin: string | null;
    hsn_sac_code: string | null;
    tax_rate_percent: string;
    taxable_value_base: string;
    cgst_base: string;
    sgst_base: string;
    igst_base: string;
    utgst_base: string;
    cess_base: string;
    is_reverse_charge: boolean;
    is_itc_eligible: boolean;
  }[] = [];

  if (ctx.organizationId && supabase) {
    const { data } = await supabase
      .from("tax_transactions")
      .select("*")
      .eq("organization_id", ctx.organizationId)
      .order("transaction_date", { ascending: false });
    txns = (data ?? []) as typeof txns;
  }

  const gstr3b = buildGstr3bSummary(
    txns.map((t) => ({
      supplyDirection: t.supply_direction,
      supplyCategory: t.supply_category,
      hsnSacCode: t.hsn_sac_code ?? undefined,
      taxRatePercent: String(t.tax_rate_percent),
      taxableValueBase: String(t.taxable_value_base),
      cgstBase: String(t.cgst_base),
      sgstBase: String(t.sgst_base),
      igstBase: String(t.igst_base),
      utgstBase: String(t.utgst_base),
      cessBase: String(t.cess_base),
      isReverseCharge: t.is_reverse_charge,
      isItcEligible: t.is_itc_eligible,
    }))
  );

  // HSN Summary
  const hsnMap = new Map<string, { hsn: string; taxable: number; tax: number }>();
  for (const t of txns) {
    const key = t.hsn_sac_code || "UNSPECIFIED";
    const cur = hsnMap.get(key) ?? { hsn: key, taxable: 0, tax: 0 };
    cur.taxable += Number(t.taxable_value_base);
    cur.tax += Number(t.cgst_base) + Number(t.sgst_base) + Number(t.igst_base);
    hsnMap.set(key, cur);
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="GST Management (India)"
        description="GSTR-1 & GSTR-3B preparation summaries, Input Tax Credit offset, HSN summary, and register exports."
        breadcrumbs={[{ label: "Dashboard", href: "/dashboard" }, { label: "GST" }]}
        actions={
          <div className="flex gap-2">
            <Button variant="outline" size="sm" asChild>
              <a href="/api/exports/gst-register?format=csv" download>
                <Download className="h-4 w-4" /> Export CSV
              </a>
            </Button>
            <Button size="sm" asChild>
              <a href="/api/exports/gst-register?format=xlsx" download>
                <Download className="h-4 w-4" /> Export Excel
              </a>
            </Button>
          </div>
        }
      />

      <div className="rounded-md border border-amber-600/30 bg-amber-500/10 px-4 py-2.5 text-xs text-[var(--text-primary)]">
        Preparation Report Notice: GSTR-1 / GSTR-3B summaries are derived from posted NAGATERRA BOOKS tax transactions for reconciliation and return preparation; direct GSTN API filing is not active.
      </div>

      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <Card>
          <CardHeader className="p-3.5 pb-1.5 sm:p-5 sm:pb-2">
            <CardDescription className="text-[11px] sm:text-xs">Outward Taxable Supplies</CardDescription>
          </CardHeader>
          <CardContent className="p-3.5 pt-0 sm:p-5 sm:pt-0">
            <MoneyDisplay amount={gstr3b.outwardTaxableSupplies} className="text-sm font-semibold sm:text-lg" />
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="p-3.5 pb-1.5 sm:p-5 sm:pb-2">
            <CardDescription className="text-[11px] sm:text-xs">Zero-Rated Exports (LUT)</CardDescription>
          </CardHeader>
          <CardContent className="p-3.5 pt-0 sm:p-5 sm:pt-0">
            <MoneyDisplay amount={gstr3b.outwardZeroRatedExports} className="text-sm font-semibold sm:text-lg" />
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="p-3.5 pb-1.5 sm:p-5 sm:pb-2">
            <CardDescription className="text-[11px] sm:text-xs">Eligible Input Tax Credit</CardDescription>
          </CardHeader>
          <CardContent className="p-3.5 pt-0 sm:p-5 sm:pt-0">
            <MoneyDisplay
              amount={
                Number(gstr3b.eligibleItcCgst) +
                Number(gstr3b.eligibleItcSgst) +
                Number(gstr3b.eligibleItcIgst)
              }
              className="text-sm font-semibold sm:text-lg"
            />
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="p-3.5 pb-1.5 sm:p-5 sm:pb-2">
            <CardDescription className="text-[11px] sm:text-xs">Net Cash GST Payable</CardDescription>
          </CardHeader>
          <CardContent className="p-3.5 pt-0 sm:p-5 sm:pt-0">
            <MoneyDisplay amount={gstr3b.totalNetGstPayable} className="text-sm font-bold sm:text-lg" />
          </CardContent>
        </Card>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>GSTR-3B Liability & ITC Offset Breakdown</CardTitle>
          </CardHeader>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Tax Head</TableHead>
                  <TableHead className="text-right">Output + RCM</TableHead>
                  <TableHead className="text-right">Eligible ITC</TableHead>
                  <TableHead className="text-right">Net Payable</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                <TableRow>
                  <TableCell>CGST</TableCell>
                  <TableCell className="text-right"><MoneyDisplay amount={Number(gstr3b.outputCgst) + Number(gstr3b.rcmPayableCgst)} /></TableCell>
                  <TableCell className="text-right"><MoneyDisplay amount={gstr3b.eligibleItcCgst} /></TableCell>
                  <TableCell className="text-right"><MoneyDisplay amount={gstr3b.netCashPayableCgst} /></TableCell>
                </TableRow>
                <TableRow>
                  <TableCell>SGST / UTGST</TableCell>
                  <TableCell className="text-right"><MoneyDisplay amount={Number(gstr3b.outputSgst) + Number(gstr3b.rcmPayableSgst)} /></TableCell>
                  <TableCell className="text-right"><MoneyDisplay amount={gstr3b.eligibleItcSgst} /></TableCell>
                  <TableCell className="text-right"><MoneyDisplay amount={gstr3b.netCashPayableSgst} /></TableCell>
                </TableRow>
                <TableRow>
                  <TableCell>IGST</TableCell>
                  <TableCell className="text-right"><MoneyDisplay amount={Number(gstr3b.outputIgst) + Number(gstr3b.rcmPayableIgst)} /></TableCell>
                  <TableCell className="text-right"><MoneyDisplay amount={gstr3b.eligibleItcIgst} /></TableCell>
                  <TableCell className="text-right"><MoneyDisplay amount={gstr3b.netCashPayableIgst} /></TableCell>
                </TableRow>
              </TableBody>
            </Table>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>HSN / SAC Summary</CardTitle>
          </CardHeader>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>HSN / SAC</TableHead>
                  <TableHead className="text-right">Taxable Value</TableHead>
                  <TableHead className="text-right">Total GST</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {Array.from(hsnMap.values()).length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={3} className="text-center text-xs text-[var(--text-muted)]">
                      No GST transactions posted yet.
                    </TableCell>
                  </TableRow>
                ) : (
                  Array.from(hsnMap.values()).map((h) => (
                    <TableRow key={h.hsn}>
                      <TableCell className="font-mono text-xs">{h.hsn}</TableCell>
                      <TableCell className="text-right"><MoneyDisplay amount={h.taxable} /></TableCell>
                      <TableCell className="text-right"><MoneyDisplay amount={h.tax} /></TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
