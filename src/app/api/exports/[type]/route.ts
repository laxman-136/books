import { NextResponse } from "next/server";
import { getErpContext } from "@/lib/services/auth-context";
import {
  fetchOrganizationAccounts,
  fetchPostedJournalsWithLines,
} from "@/lib/services/erp-data";
import { computeTrialBalance } from "@/lib/accounting/engine";
import { buildCsvBuffer, buildExcelBuffer } from "@/lib/export/tabular";
import { createServerSupabaseClient } from "@/lib/supabase/server";

export async function GET(
  req: Request,
  context: { params: Promise<{ type: string }> }
) {
  try {
    const { type } = await context.params;
    const url = new URL(req.url);
    const format = url.searchParams.get("format") === "xlsx" ? "xlsx" : "csv";
    const asOfDate = url.searchParams.get("asOfDate") || new Date().toISOString().slice(0, 10);

    const ctx = await getErpContext({ requireAuth: false });
    if (!ctx.organizationId) {
      return NextResponse.json({ error: "Authentication required." }, { status: 401 });
    }

    let columns: { key: string; header: string; width?: number }[] = [];
    let rows: Record<string, string | number | null | undefined>[] = [];
    const filename = `nagaterra-${type}-${asOfDate}`;

    if (type === "trial-balance") {
      const [accounts, journals] = await Promise.all([
        fetchOrganizationAccounts(ctx.organizationId),
        fetchPostedJournalsWithLines(ctx.organizationId),
      ]);
      const tb = computeTrialBalance(accounts, journals, asOfDate);
      columns = [
        { key: "code", header: "Code", width: 12 },
        { key: "name", header: "Account", width: 32 },
        { key: "accountType", header: "Type", width: 14 },
        { key: "debitTotal", header: "Debit (INR)", width: 18 },
        { key: "creditTotal", header: "Credit (INR)", width: 18 },
        { key: "netBalance", header: "Net Balance", width: 18 },
        { key: "netSide", header: "Dr/Cr", width: 10 },
      ];
      rows = tb.rows.map((r) => ({ ...r }));
    } else if (type === "gst-register") {
      const supabase = await createServerSupabaseClient();
      const { data } = supabase
        ? await supabase
            .from("tax_transactions")
            .select(
              "transaction_date, document_number, supply_direction, supply_category, party_gstin, hsn_sac_code, tax_rate_percent, taxable_value_base, cgst_base, sgst_base, igst_base"
            )
            .eq("organization_id", ctx.organizationId)
            .order("transaction_date", { ascending: false })
        : { data: [] };

      columns = [
        { key: "transaction_date", header: "Date", width: 14 },
        { key: "document_number", header: "Document #", width: 20 },
        { key: "supply_direction", header: "Direction", width: 12 },
        { key: "supply_category", header: "Category", width: 14 },
        { key: "party_gstin", header: "GSTIN", width: 18 },
        { key: "hsn_sac_code", header: "HSN/SAC", width: 12 },
        { key: "tax_rate_percent", header: "Rate %", width: 10 },
        { key: "taxable_value_base", header: "Taxable (INR)", width: 16 },
        { key: "cgst_base", header: "CGST", width: 14 },
        { key: "sgst_base", header: "SGST", width: 14 },
        { key: "igst_base", header: "IGST", width: 14 },
      ];
      rows = data ?? [];
    } else {
      return NextResponse.json({ error: `Unknown export type: ${type}` }, { status: 400 });
    }

    if (format === "xlsx") {
      const buffer = await buildExcelBuffer(type, columns, rows);
      return new NextResponse(new Uint8Array(buffer), {
        headers: {
          "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
          "Content-Disposition": `attachment; filename="${filename}.xlsx"`,
        },
      });
    }

    const csv = buildCsvBuffer(columns, rows);
    return new NextResponse(new Uint8Array(csv), {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="${filename}.csv"`,
      },
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Export failed." },
      { status: 500 }
    );
  }
}
