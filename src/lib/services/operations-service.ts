"use server";

import { revalidatePath } from "next/cache";
import Decimal from "decimal.js";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { getErpContext } from "./auth-context";
import { fetchOrganizationAccounts } from "./erp-data";
import { computeGstLine } from "@/lib/gst/engine";
import { quoteOutgoingWacCost } from "@/lib/inventory/engine";
import { computeRealisedFxGainLoss } from "@/lib/accounting/engine";
import { INDIAN_STATES, SYSTEM_ACCOUNT_CODES } from "@/lib/constants/india";
import { D, roundMoney, toDbString } from "@/lib/utils/decimal";
import {
  expenseSchema,
  partySchema,
  productSchema,
  salesInvoiceSchema,
} from "@/lib/validators/schemas";

export async function createPartyAction(raw: unknown) {
  const ctx = await getErpContext({ requireAuth: true });
  if (!ctx.organizationId) return { error: "Organization not found." };

  const parsed = partySchema.safeParse(raw);
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Invalid party details." };
  }

  const d = parsed.data;
  const isIndia = d.country.trim().toLowerCase() === "india";
  if (d.gstin && isIndia && d.gstin.slice(0, 2) !== d.stateCode) {
    return {
      error: `GSTIN state prefix (${d.gstin.slice(0, 2)}) does not match selected State (${d.stateCode}).`,
    };
  }
  if (d.gstin && d.pan && isIndia && d.gstin.slice(2, 12) !== d.pan) {
    return {
      error: `PAN embedded in GSTIN (${d.gstin.slice(2, 12)}) does not match entered PAN (${d.pan}).`,
    };
  }

  const resolvedStateCode = isIndia ? d.stateCode || "27" : "97";
  const resolvedStateName = isIndia
    ? INDIAN_STATES.find((s) => s.code === resolvedStateCode)?.name ?? null
    : d.stateName || null;

  const supabase = await createServerSupabaseClient();
  if (!supabase) return { error: "Database not configured." };

  const { error } = await supabase.from("parties").insert({
    organization_id: ctx.organizationId,
    code: d.code,
    party_type: d.partyType,
    name: d.name,
    company_name: d.companyName || null,
    contact_person: d.contactPerson || null,
    email: d.email || null,
    phone: d.phone || null,
    gstin: isIndia ? d.gstin || null : null,
    pan: isIndia ? d.pan || null : null,
    state_code: resolvedStateCode,
    state_name: resolvedStateName,
    country: d.country,
    currency_code: d.currencyCode,
    payment_terms_days: d.paymentTermsDays,
    credit_limit: toDbString(d.creditLimit || "0", 4),
    opening_balance: toDbString(d.openingBalance || "0", 4),
    opening_balance_type: d.openingBalanceType,
  });

  if (error) {
    if (error.code === "23505") {
      return { error: `Party code "${d.code}" already exists. Choose a unique code.` };
    }
    return { error: error.message };
  }
  revalidatePath("/parties");
  return { success: true };
}

export async function togglePartyActiveAction(partyId: string, isActive: boolean) {
  const ctx = await getErpContext({ requireAuth: true });
  if (!ctx.organizationId) return { error: "Organization not found." };

  const supabase = await createServerSupabaseClient();
  if (!supabase) return { error: "Database not configured." };

  const { error } = await supabase
    .from("parties")
    .update({ is_active: isActive })
    .eq("id", partyId)
    .eq("organization_id", ctx.organizationId);

  if (error) return { error: error.message };

  await supabase.from("audit_logs").insert({
    organization_id: ctx.organizationId,
    actor_id: ctx.userId,
    entity_type: "party",
    entity_id: partyId,
    action: isActive ? "reactivate" : "archive",
  });

  revalidatePath("/parties");
  revalidatePath("/sales");
  revalidatePath("/purchases");
  revalidatePath("/import-export");
  return { success: true };
}

export async function updatePartyAction(partyId: string, raw: unknown) {
  const ctx = await getErpContext({ requireAuth: true });
  if (!ctx.organizationId) return { error: "Organization not found." };

  const parsed = partySchema.safeParse(raw);
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Invalid party details." };
  }

  const d = parsed.data;
  const isIndia = d.country.trim().toLowerCase() === "india";
  if (d.gstin && isIndia && d.gstin.slice(0, 2) !== d.stateCode) {
    return {
      error: `GSTIN state prefix (${d.gstin.slice(0, 2)}) does not match selected State (${d.stateCode}).`,
    };
  }
  if (d.gstin && d.pan && isIndia && d.gstin.slice(2, 12) !== d.pan) {
    return {
      error: `PAN embedded in GSTIN (${d.gstin.slice(2, 12)}) does not match entered PAN (${d.pan}).`,
    };
  }

  const resolvedStateCode = isIndia ? d.stateCode || "27" : "97";
  const resolvedStateName = isIndia
    ? INDIAN_STATES.find((s) => s.code === resolvedStateCode)?.name ?? null
    : d.stateName || null;

  const supabase = await createServerSupabaseClient();
  if (!supabase) return { error: "Database not configured." };

  const { error } = await supabase
    .from("parties")
    .update({
      code: d.code,
      party_type: d.partyType,
      name: d.name,
      company_name: d.companyName || null,
      contact_person: d.contactPerson || null,
      email: d.email || null,
      phone: d.phone || null,
      gstin: isIndia ? d.gstin || null : null,
      pan: isIndia ? d.pan || null : null,
      state_code: resolvedStateCode,
      state_name: resolvedStateName,
      country: d.country,
      currency_code: d.currencyCode,
      payment_terms_days: d.paymentTermsDays,
    })
    .eq("id", partyId)
    .eq("organization_id", ctx.organizationId);

  if (error) {
    if (error.code === "23505") {
      return { error: `Party code "${d.code}" already exists. Choose a unique code.` };
    }
    return { error: error.message };
  }

  await supabase.from("audit_logs").insert({
    organization_id: ctx.organizationId,
    actor_id: ctx.userId,
    entity_type: "party",
    entity_id: partyId,
    action: "update",
    after_data: { code: d.code, name: d.name, party_type: d.partyType },
  });

  revalidatePath("/parties");
  revalidatePath("/sales");
  revalidatePath("/purchases");
  revalidatePath("/import-export");
  return { success: true };
}

export async function deleteUnusedPartyAction(partyId: string) {
  const ctx = await getErpContext({ requireAuth: true });
  if (!ctx.organizationId) return { error: "Organization not found." };

  const supabase = await createServerSupabaseClient();
  if (!supabase) return { error: "Database not configured." };

  // Enforce ERP integrity: never hard-delete a party referenced by any ledger or trade record
  const checks = await Promise.all([
    supabase.from("sales_invoices").select("id", { count: "exact", head: true }).eq("organization_id", ctx.organizationId).eq("party_id", partyId),
    supabase.from("purchase_bills").select("id", { count: "exact", head: true }).eq("organization_id", ctx.organizationId).eq("party_id", partyId),
    supabase.from("receipts").select("id", { count: "exact", head: true }).eq("organization_id", ctx.organizationId).eq("party_id", partyId),
    supabase.from("payments").select("id", { count: "exact", head: true }).eq("organization_id", ctx.organizationId).eq("party_id", partyId),
    supabase.from("expenses").select("id", { count: "exact", head: true }).eq("organization_id", ctx.organizationId).eq("party_id", partyId),
    supabase.from("journal_entry_lines").select("id", { count: "exact", head: true }).eq("organization_id", ctx.organizationId).eq("party_id", partyId),
    supabase.from("import_shipments").select("id", { count: "exact", head: true }).eq("organization_id", ctx.organizationId).eq("supplier_id", partyId),
    supabase.from("export_shipments").select("id", { count: "exact", head: true }).eq("organization_id", ctx.organizationId).eq("customer_id", partyId),
  ]);

  const totalRefs = checks.reduce((sum, res) => sum + (res.count ?? 0), 0);
  if (totalRefs > 0) {
    return {
      error:
        "Cannot delete this party because it has linked transactions or ledger entries. Archive (Deactivate) it instead to preserve accounting & GST audit history.",
    };
  }

  const { error } = await supabase
    .from("parties")
    .delete()
    .eq("id", partyId)
    .eq("organization_id", ctx.organizationId);

  if (error) return { error: error.message };

  await supabase.from("audit_logs").insert({
    organization_id: ctx.organizationId,
    actor_id: ctx.userId,
    entity_type: "party",
    entity_id: partyId,
    action: "delete_unused",
  });

  revalidatePath("/parties");
  revalidatePath("/sales");
  revalidatePath("/purchases");
  revalidatePath("/import-export");
  return { success: true };
}

export async function createProductAction(raw: unknown) {
  const ctx = await getErpContext({ requireAuth: true });
  if (!ctx.organizationId) return { error: "Organization not found." };

  const parsed = productSchema.safeParse(raw);
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Invalid product details." };
  }

  const supabase = await createServerSupabaseClient();
  if (!supabase) return { error: "Database not configured." };

  const d = parsed.data;
  const isService = d.productType === "service";
  const { error } = await supabase.from("products").insert({
    organization_id: ctx.organizationId,
    sku: d.sku,
    name: d.name,
    product_type: d.productType,
    hsn_sac_code: d.hsnSacCode || null,
    unit_id: d.unitId,
    category_id: d.categoryId || null,
    default_tax_rate_id: d.defaultTaxRateId || null,
    purchase_price: toDbString(d.purchasePrice || "0", 4),
    sales_price: toDbString(d.salesPrice || "0", 4),
    reorder_level: isService ? "0.0000" : toDbString(d.reorderLevel || "0", 4),
    weight_kg: isService ? "0.0000" : toDbString(d.weightKg || "0", 4),
    volume_cbm: isService ? "0.000000" : toDbString(d.volumeCbm || "0", 6),
    track_inventory: isService ? false : d.trackInventory,
    track_batches: isService ? false : d.trackBatches,
    track_expiry: isService ? false : d.trackExpiry,
  });

  if (error) {
    if (error.code === "23505") {
      return { error: `SKU "${d.sku}" already exists. Choose a unique SKU.` };
    }
    return { error: error.message };
  }
  revalidatePath("/products");
  revalidatePath("/inventory");
  return { success: true };
}

export async function updateProductAction(productId: string, raw: unknown) {
  const ctx = await getErpContext({ requireAuth: true });
  if (!ctx.organizationId) return { error: "Organization not found." };

  const parsed = productSchema.safeParse(raw);
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Invalid product details." };
  }

  const supabase = await createServerSupabaseClient();
  if (!supabase) return { error: "Database not configured." };

  const d = parsed.data;
  const isService = d.productType === "service";
  const { error } = await supabase
    .from("products")
    .update({
      sku: d.sku,
      name: d.name,
      product_type: d.productType,
      hsn_sac_code: d.hsnSacCode || null,
      unit_id: d.unitId,
      category_id: d.categoryId || null,
      default_tax_rate_id: d.defaultTaxRateId || null,
      purchase_price: toDbString(d.purchasePrice || "0", 4),
      sales_price: toDbString(d.salesPrice || "0", 4),
      reorder_level: isService ? "0.0000" : toDbString(d.reorderLevel || "0", 4),
      weight_kg: isService ? "0.0000" : toDbString(d.weightKg || "0", 4),
      volume_cbm: isService ? "0.000000" : toDbString(d.volumeCbm || "0", 6),
      track_inventory: isService ? false : d.trackInventory,
      track_batches: isService ? false : d.trackBatches,
      track_expiry: isService ? false : d.trackExpiry,
    })
    .eq("id", productId)
    .eq("organization_id", ctx.organizationId);

  if (error) {
    if (error.code === "23505") {
      return { error: `SKU "${d.sku}" already exists. Choose a unique SKU.` };
    }
    return { error: error.message };
  }

  await supabase.from("audit_logs").insert({
    organization_id: ctx.organizationId,
    actor_id: ctx.userId,
    entity_type: "product",
    entity_id: productId,
    action: "update",
    after_data: { sku: d.sku, name: d.name, product_type: d.productType },
  });

  revalidatePath("/products");
  revalidatePath("/inventory");
  revalidatePath("/sales");
  revalidatePath("/purchases");
  return { success: true };
}

export async function toggleProductActiveAction(productId: string, isActive: boolean) {
  const ctx = await getErpContext({ requireAuth: true });
  if (!ctx.organizationId) return { error: "Organization not found." };

  const supabase = await createServerSupabaseClient();
  if (!supabase) return { error: "Database not configured." };

  const { error } = await supabase
    .from("products")
    .update({ is_active: isActive })
    .eq("id", productId)
    .eq("organization_id", ctx.organizationId);

  if (error) return { error: error.message };

  await supabase.from("audit_logs").insert({
    organization_id: ctx.organizationId,
    actor_id: ctx.userId,
    entity_type: "product",
    entity_id: productId,
    action: isActive ? "reactivate" : "archive",
  });

  revalidatePath("/products");
  revalidatePath("/inventory");
  revalidatePath("/sales");
  revalidatePath("/purchases");
  return { success: true };
}

export async function deleteUnusedProductAction(productId: string) {
  const ctx = await getErpContext({ requireAuth: true });
  if (!ctx.organizationId) return { error: "Organization not found." };

  const supabase = await createServerSupabaseClient();
  if (!supabase) return { error: "Database not configured." };

  const checks = await Promise.all([
    supabase.from("stock_movements").select("id", { count: "exact", head: true }).eq("organization_id", ctx.organizationId).eq("product_id", productId),
    supabase.from("sales_invoice_items").select("id", { count: "exact", head: true }).eq("organization_id", ctx.organizationId).eq("product_id", productId),
    supabase.from("purchase_bill_items").select("id", { count: "exact", head: true }).eq("organization_id", ctx.organizationId).eq("product_id", productId),
    supabase.from("landed_cost_allocations").select("id", { count: "exact", head: true }).eq("organization_id", ctx.organizationId).eq("product_id", productId),
  ]);

  const totalRefs = checks.reduce((sum, res) => sum + (res.count ?? 0), 0);
  if (totalRefs > 0) {
    return {
      error:
        "Cannot delete this product because it has stock movements, invoices, or purchase bills. Archive (Deactivate) it instead to preserve inventory & ledger history.",
    };
  }

  const { error } = await supabase
    .from("products")
    .delete()
    .eq("id", productId)
    .eq("organization_id", ctx.organizationId);

  if (error) return { error: error.message };

  await supabase.from("audit_logs").insert({
    organization_id: ctx.organizationId,
    actor_id: ctx.userId,
    entity_type: "product",
    entity_id: productId,
    action: "delete_unused",
  });

  revalidatePath("/products");
  revalidatePath("/inventory");
  revalidatePath("/sales");
  revalidatePath("/purchases");
  return { success: true };
}

export async function createSalesInvoiceAction(raw: unknown, postImmediately = false) {
  const ctx = await getErpContext({ requireAuth: true });
  if (!ctx.organizationId || !ctx.financialYearId || !ctx.userId) {
    return { error: "Organization context not initialized." };
  }

  const parsed = salesInvoiceSchema.safeParse(raw);
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Invalid invoice data." };
  }

  const supabase = await createServerSupabaseClient();
  if (!supabase) return { error: "Database not configured." };

  const d = parsed.data;
  const [{ data: company }, { data: party }] = await Promise.all([
    supabase
      .from("company_settings")
      .select("state_code")
      .eq("organization_id", ctx.organizationId)
      .single(),
    supabase
      .from("parties")
      .select("gstin, state_code")
      .eq("id", d.partyId)
      .single(),
  ]);

  const companyState = company?.state_code ?? "27";
  const posState = d.placeOfSupplyState || party?.state_code || companyState;

  let subtotalFc = new Decimal(0);
  let discountFc = new Decimal(0);
  let cgstBase = new Decimal(0);
  let sgstBase = new Decimal(0);
  let igstBase = new Decimal(0);
  let totalFc = new Decimal(0);
  let totalBase = new Decimal(0);

  const computedItems = d.items.map((item, idx) => {
    const lineBreakdown = computeGstLine(
      {
        hsnSacCode: item.hsnSacCode,
        description: item.description,
        quantity: item.quantity,
        rateFc: item.rateFc,
        discountFc: item.discountFc,
        gstRatePercent: item.gstRatePercent,
        isExport: d.isExport,
        exportType: d.exportType,
      },
      {
        companyStateCode: companyState,
        placeOfSupplyStateCode: posState,
        exchangeRate: d.exchangeRate,
      }
    );

    const gross = D(item.quantity).times(D(item.rateFc));
    subtotalFc = subtotalFc.plus(gross);
    discountFc = discountFc.plus(D(item.discountFc));
    cgstBase = cgstBase.plus(D(lineBreakdown.cgstBase));
    sgstBase = sgstBase.plus(D(lineBreakdown.sgstBase)).plus(D(lineBreakdown.utgstBase));
    igstBase = igstBase.plus(D(lineBreakdown.igstBase));
    totalFc = totalFc.plus(D(lineBreakdown.lineTotalFc));
    totalBase = totalBase.plus(D(lineBreakdown.lineTotalBase));

    return {
      line_number: idx + 1,
      product_id: item.productId || null,
      warehouse_id: item.warehouseId || null,
      description: item.description,
      hsn_sac_code: item.hsnSacCode || null,
      quantity: toDbString(item.quantity, 4),
      unit_code: item.unitCode,
      rate_fc: toDbString(item.rateFc, 4),
      discount_fc: toDbString(item.discountFc, 4),
      taxable_fc: toDbString(lineBreakdown.taxableFc, 4),
      gst_rate_percent: toDbString(item.gstRatePercent, 4),
      cgst_base: toDbString(lineBreakdown.cgstBase, 4),
      sgst_base: toDbString(lineBreakdown.sgstBase, 4),
      igst_base: toDbString(lineBreakdown.igstBase, 4),
      line_total_fc: toDbString(lineBreakdown.lineTotalFc, 4),
      line_total_base: toDbString(lineBreakdown.lineTotalBase, 4),
    };
  });

  const taxableFc = subtotalFc.minus(discountFc);
  const taxFc = cgstBase.plus(sgstBase).plus(igstBase).div(D(d.exchangeRate));

  const { data: invoice, error: invErr } = await supabase
    .from("sales_invoices")
    .insert({
      organization_id: ctx.organizationId,
      financial_year_id: ctx.financialYearId,
      invoice_number: d.invoiceNumber,
      document_type: d.documentType,
      invoice_date: d.invoiceDate,
      due_date: d.dueDate || null,
      party_id: d.partyId,
      customer_gstin: party?.gstin ?? null,
      place_of_supply_state: posState,
      is_export: d.isExport,
      export_type: d.isExport ? d.exportType ?? "lut_zero_rated" : null,
      currency_code: d.currencyCode,
      exchange_rate: toDbString(d.exchangeRate, 6),
      subtotal_fc: toDbString(subtotalFc, 4),
      discount_fc: toDbString(discountFc, 4),
      taxable_fc: toDbString(taxableFc, 4),
      cgst_base: toDbString(cgstBase, 4),
      sgst_base: toDbString(sgstBase, 4),
      igst_base: toDbString(igstBase, 4),
      tax_fc: toDbString(taxFc, 4),
      total_fc: toDbString(totalFc, 4),
      total_base: toDbString(totalBase, 4),
      status: "draft",
      notes: d.notes || null,
      created_by: ctx.userId,
    })
    .select("id")
    .single();

  if (invErr || !invoice) {
    return { error: invErr?.message ?? "Failed to create sales invoice." };
  }

  const { error: itemsErr } = await supabase.from("sales_invoice_items").insert(
    computedItems.map((ci) => ({
      ...ci,
      organization_id: ctx.organizationId!,
      sales_invoice_id: invoice.id,
    }))
  );

  if (itemsErr) return { error: itemsErr.message };

  if (postImmediately) {
    const postRes = await postSalesInvoiceAction(invoice.id);
    if (postRes.error) return postRes;
  }

  revalidatePath("/sales");
  return { success: true, invoiceId: invoice.id };
}

/**
 * Posts a draft Sales Invoice atomically:
 * 1. Builds balanced AR / Sales / Output GST / COGS / Inventory journal entry
 * 2. Posts via `post_journal_entry` RPC
 * 3. Deducts stock via `post_stock_movement` RPC (WAC + negative stock check)
 * 4. Inserts GST tax_transactions
 */
export async function postSalesInvoiceAction(invoiceId: string) {
  const ctx = await getErpContext({ requireAuth: true });
  if (!ctx.organizationId || !ctx.userId) return { error: "Authentication required." };

  const supabase = await createServerSupabaseClient();
  if (!supabase) return { error: "Database not configured." };

  const { data: inv, error: invErr } = await supabase
    .from("sales_invoices")
    .select("*, sales_invoice_items(*)")
    .eq("id", invoiceId)
    .eq("organization_id", ctx.organizationId)
    .single();

  if (invErr || !inv) return { error: "Invoice not found." };
  if (inv.status === "posted") return { success: true };

  const accounts = await fetchOrganizationAccounts(ctx.organizationId);
  const byCode = (code: string) => {
    const found = accounts.find((a) => a.code === code);
    if (!found) throw new Error(`System account ${code} missing in Chart of Accounts.`);
    return found.id;
  };

  const isCreditNote = inv.document_type === "credit_note" || inv.document_type === "sales_return";
  const revenueAccId = byCode(
    inv.is_export ? SYSTEM_ACCOUNT_CODES.EXPORT_SALES : SYSTEM_ACCOUNT_CODES.DOMESTIC_SALES
  );
  const arAccId = byCode(SYSTEM_ACCOUNT_CODES.ACCOUNTS_RECEIVABLE);
  const cogsAccId = byCode(SYSTEM_ACCOUNT_CODES.COGS);
  const invAccId = byCode(SYSTEM_ACCOUNT_CODES.INVENTORY);

  const { data: appSettings } = await supabase
    .from("application_settings")
    .select("allow_negative_stock")
    .eq("organization_id", ctx.organizationId)
    .single();

  // Compute total COGS across tracked inventory items
  let totalCogs = new Decimal(0);
  const stockMovementsToPost: {
    productId: string;
    warehouseId: string;
    qtyDelta: string;
    unitCost: string;
    totalCost: string;
  }[] = [];

  for (const item of inv.sales_invoice_items ?? []) {
    if (!item.product_id || !item.warehouse_id) continue;
    const { data: prod } = await supabase
      .from("products")
      .select("track_inventory, purchase_price")
      .eq("id", item.product_id)
      .single();
    if (!prod?.track_inventory) continue;

    const { data: bal } = await supabase
      .from("stock_balances")
      .select("quantity_on_hand, total_value")
      .eq("organization_id", ctx.organizationId)
      .eq("product_id", item.product_id)
      .eq("warehouse_id", item.warehouse_id)
      .maybeSingle();

    const availQty = String(bal?.quantity_on_hand ?? "0");
    const availVal = String(bal?.total_value ?? "0");

    let unitCost = String(prod.purchase_price ?? "0");
    let costBase = roundMoney(D(item.quantity).times(D(unitCost)), 2).toFixed(2);

    if (!isCreditNote) {
      const quoted = quoteOutgoingWacCost({
        availableQty: availQty,
        availableValue: availVal,
        issueQty: String(item.quantity),
        allowNegativeStock: Boolean(appSettings?.allow_negative_stock),
      });
      unitCost = quoted.unitCost;
      costBase = quoted.totalCost;
    }

    totalCogs = totalCogs.plus(D(costBase));
    stockMovementsToPost.push({
      productId: item.product_id,
      warehouseId: item.warehouse_id,
      qtyDelta: isCreditNote ? String(item.quantity) : `-${item.quantity}`,
      unitCost,
      totalCost: isCreditNote ? costBase : `-${costBase}`,
    });
  }

  const totalBase = roundMoney(D(inv.total_base), 2);
  const cgst = roundMoney(D(inv.cgst_base), 2);
  const sgst = roundMoney(D(inv.sgst_base), 2);
  const igst = roundMoney(D(inv.igst_base), 2);
  const netSalesBase = totalBase.minus(cgst).minus(sgst).minus(igst);

  const lines: {
    account_id: string;
    party_id?: string | null;
    description: string;
    debit_base: string;
    credit_base: string;
  }[] = [];

  const addLine = (
    accountId: string,
    desc: string,
    debit: Decimal,
    credit: Decimal,
    partyId: string | null = null
  ) => {
    const dAmt = isCreditNote ? credit : debit;
    const cAmt = isCreditNote ? debit : credit;
    if (dAmt.eq(0) && cAmt.eq(0)) return;
    lines.push({
      account_id: accountId,
      party_id: partyId,
      description: desc,
      debit_base: toDbString(dAmt, 4),
      credit_base: toDbString(cAmt, 4),
    });
  };

  addLine(arAccId, `Invoice ${inv.invoice_number}`, totalBase, new Decimal(0), inv.party_id);
  addLine(revenueAccId, `Sales ${inv.invoice_number}`, new Decimal(0), netSalesBase);
  if (cgst.gt(0)) addLine(byCode(SYSTEM_ACCOUNT_CODES.OUTPUT_CGST), "Output CGST", new Decimal(0), cgst);
  if (sgst.gt(0)) addLine(byCode(SYSTEM_ACCOUNT_CODES.OUTPUT_SGST), "Output SGST", new Decimal(0), sgst);
  if (igst.gt(0)) addLine(byCode(SYSTEM_ACCOUNT_CODES.OUTPUT_IGST), "Output IGST", new Decimal(0), igst);

  if (totalCogs.gt(0)) {
    addLine(cogsAccId, `COGS ${inv.invoice_number}`, totalCogs, new Decimal(0));
    addLine(invAccId, `Inventory Out ${inv.invoice_number}`, new Decimal(0), totalCogs);
  }

  const { data: je, error: jeErr } = await supabase
    .from("journal_entries")
    .insert({
      organization_id: ctx.organizationId,
      financial_year_id: inv.financial_year_id,
      entry_number: `JE-${inv.invoice_number}`,
      entry_date: inv.invoice_date,
      entry_type: "sales",
      status: "draft",
      source_type: "sales_invoice",
      source_id: inv.id,
      idempotency_key: `sales_invoice:${inv.id}`,
      currency_code: inv.currency_code,
      exchange_rate: inv.exchange_rate,
      narration: `${inv.is_export ? "Export" : "Domestic"} Sales ${inv.invoice_number}`,
      created_by: ctx.userId,
    })
    .select("id")
    .single();

  if (jeErr || !je) return { error: jeErr?.message ?? "Failed to create invoice journal." };

  const { error: jelErr } = await supabase.from("journal_entry_lines").insert(
    lines.map((l, idx) => ({
      organization_id: ctx.organizationId!,
      journal_entry_id: je.id,
      line_number: idx + 1,
      account_id: l.account_id,
      party_id: l.party_id ?? null,
      description: l.description,
      debit_fc: l.debit_base,
      credit_fc: l.credit_base,
      debit_base: l.debit_base,
      credit_base: l.credit_base,
    }))
  );
  if (jelErr) return { error: jelErr.message };

  const { error: postErr } = await supabase.rpc("post_journal_entry", {
    p_entry_id: je.id,
    p_actor_id: ctx.userId,
  });
  if (postErr) return { error: postErr.message };

  for (const sm of stockMovementsToPost) {
    const { error: smErr } = await supabase.rpc("post_stock_movement", {
      p_org_id: ctx.organizationId,
      p_movement_date: inv.invoice_date,
      p_product_id: sm.productId,
      p_warehouse_id: sm.warehouseId,
      p_movement_type: isCreditNote ? "return_in" : "sale_out",
      p_quantity_delta: sm.qtyDelta,
      p_unit_cost: sm.unitCost,
      p_total_cost: sm.totalCost,
      p_source_type: "sales_invoice",
      p_source_id: inv.id,
      p_journal_entry_id: je.id,
      p_batch_number: null,
      p_expiry_date: null,
      p_notes: `Sales Invoice ${inv.invoice_number}`,
      p_actor_id: ctx.userId,
    });
    if (smErr) return { error: smErr.message };
  }

  // Record GST tax ledger rows
  await supabase.from("tax_transactions").insert(
    (inv.sales_invoice_items ?? []).map((item: Record<string, unknown>) => ({
      organization_id: ctx.organizationId!,
      financial_year_id: inv.financial_year_id,
      transaction_date: inv.invoice_date,
      source_type: isCreditNote ? "credit_note" : "sales_invoice",
      source_id: inv.id,
      document_number: inv.invoice_number,
      party_id: inv.party_id,
      party_gstin: inv.customer_gstin,
      supply_direction: "output",
      supply_category: inv.is_export
        ? inv.export_type === "with_igst"
          ? "export_igst"
          : "export_lut"
        : inv.customer_gstin
        ? "b2b"
        : "b2c",
      place_of_supply_state: inv.place_of_supply_state,
      hsn_sac_code: item.hsn_sac_code ?? null,
      tax_rate_percent: item.gst_rate_percent ?? 0,
      taxable_value_base: roundMoney(D(String(item.taxable_fc ?? 0)).times(D(String(inv.exchange_rate))), 2).toFixed(4),
      cgst_base: item.cgst_base ?? 0,
      sgst_base: item.sgst_base ?? 0,
      igst_base: item.igst_base ?? 0,
      journal_entry_id: je.id,
    }))
  );

  await supabase
    .from("sales_invoices")
    .update({ status: "posted", journal_entry_id: je.id, posted_by: ctx.userId, posted_at: new Date().toISOString() })
    .eq("id", inv.id);

  revalidatePath("/sales");
  revalidatePath("/inventory");
  revalidatePath("/accounting");
  revalidatePath("/gst");
  revalidatePath("/dashboard");
  return { success: true };
}

export async function createAndPostPurchaseBillAction(input: {
  billNumber: string;
  supplierInvoiceNumber?: string;
  billDate: string;
  dueDate?: string;
  partyId: string;
  isImport: boolean;
  isReverseCharge?: boolean;
  currencyCode: string;
  exchangeRate: string;
  warehouseId: string;
  productId: string;
  description: string;
  hsnSacCode?: string;
  quantity: string;
  rateFc: string;
  gstRatePercent: string;
  freightBase?: string;
  postImmediately: boolean;
}) {
  const ctx = await getErpContext({ requireAuth: true });
  if (!ctx.organizationId || !ctx.financialYearId || !ctx.userId) {
    return { error: "Organization context not initialized." };
  }
  const supabase = await createServerSupabaseClient();
  if (!supabase) return { error: "Database not configured." };

  const [{ data: company }, { data: party }] = await Promise.all([
    supabase.from("company_settings").select("state_code").eq("organization_id", ctx.organizationId).single(),
    supabase.from("parties").select("gstin, state_code").eq("id", input.partyId).single(),
  ]);

  const companyState = company?.state_code ?? "27";
  const supplierState = party?.state_code ?? companyState;
  const gst = computeGstLine(
    {
      description: input.description,
      hsnSacCode: input.hsnSacCode,
      quantity: input.quantity,
      rateFc: input.rateFc,
      gstRatePercent: input.isImport ? "0" : input.gstRatePercent,
    },
    {
      companyStateCode: companyState,
      placeOfSupplyStateCode: supplierState,
      exchangeRate: input.exchangeRate,
      isReverseCharge: input.isReverseCharge,
    }
  );

  const freight = roundMoney(D(input.freightBase ?? "0"), 2);
  const totalBase = roundMoney(D(gst.lineTotalBase).plus(freight), 2);
  const goodsBase = roundMoney(D(gst.taxableBase), 2);

  const { data: bill, error: billErr } = await supabase
    .from("purchase_bills")
    .insert({
      organization_id: ctx.organizationId,
      financial_year_id: ctx.financialYearId,
      bill_number: input.billNumber,
      supplier_invoice_number: input.supplierInvoiceNumber || null,
      document_type: input.isImport ? "import_bill" : "bill",
      bill_date: input.billDate,
      due_date: input.dueDate || null,
      party_id: input.partyId,
      supplier_gstin: party?.gstin ?? null,
      is_import: input.isImport,
      is_reverse_charge: Boolean(input.isReverseCharge),
      currency_code: input.currencyCode,
      exchange_rate: toDbString(input.exchangeRate, 6),
      subtotal_fc: toDbString(gst.taxableFc, 4),
      freight_base: toDbString(freight, 4),
      cgst_base: toDbString(gst.cgstBase, 4),
      sgst_base: toDbString(gst.sgstBase, 4),
      igst_base: toDbString(gst.igstBase, 4),
      total_fc: toDbString(gst.lineTotalFc, 4),
      total_base: toDbString(totalBase, 4),
      status: "draft",
      created_by: ctx.userId,
    })
    .select("id")
    .single();

  if (billErr || !bill) return { error: billErr?.message ?? "Failed to create purchase bill." };

  const { error: itemErr } = await supabase.from("purchase_bill_items").insert({
    organization_id: ctx.organizationId,
    purchase_bill_id: bill.id,
    line_number: 1,
    product_id: input.productId,
    warehouse_id: input.warehouseId,
    description: input.description,
    hsn_sac_code: input.hsnSacCode || null,
    quantity: toDbString(input.quantity, 4),
    rate_fc: toDbString(input.rateFc, 4),
    taxable_fc: toDbString(gst.taxableFc, 4),
    gst_rate_percent: toDbString(input.isImport ? "0" : input.gstRatePercent, 4),
    cgst_base: toDbString(gst.cgstBase, 4),
    sgst_base: toDbString(gst.sgstBase, 4),
    igst_base: toDbString(gst.igstBase, 4),
    line_total_fc: toDbString(gst.lineTotalFc, 4),
    line_total_base: toDbString(gst.lineTotalBase, 4),
  });
  if (itemErr) return { error: itemErr.message };

  if (input.postImmediately) {
    const accounts = await fetchOrganizationAccounts(ctx.organizationId);
    const byCode = (code: string) => {
      const f = accounts.find((a) => a.code === code);
      if (!f) throw new Error(`Account ${code} missing`);
      return f.id;
    };

    const invDebit = goodsBase.plus(freight);
    const cgst = D(gst.cgstBase);
    const sgst = D(gst.sgstBase);
    const igst = D(gst.igstBase);

    const jeLines: { account_id: string; party_id?: string | null; description: string; debit_base: string; credit_base: string }[] = [
      { account_id: byCode(SYSTEM_ACCOUNT_CODES.INVENTORY), description: `Purchase ${input.billNumber}`, debit_base: toDbString(invDebit, 4), credit_base: "0.0000" },
      { account_id: byCode(SYSTEM_ACCOUNT_CODES.ACCOUNTS_PAYABLE), party_id: input.partyId, description: `Payable ${input.billNumber}`, debit_base: "0.0000", credit_base: toDbString(totalBase, 4) },
    ];
    if (cgst.gt(0)) jeLines.push({ account_id: byCode(SYSTEM_ACCOUNT_CODES.INPUT_CGST), description: "Input CGST", debit_base: toDbString(cgst, 4), credit_base: "0.0000" });
    if (sgst.gt(0)) jeLines.push({ account_id: byCode(SYSTEM_ACCOUNT_CODES.INPUT_SGST), description: "Input SGST", debit_base: toDbString(sgst, 4), credit_base: "0.0000" });
    if (igst.gt(0)) jeLines.push({ account_id: byCode(SYSTEM_ACCOUNT_CODES.INPUT_IGST), description: "Input IGST", debit_base: toDbString(igst, 4), credit_base: "0.0000" });

    const { data: je } = await supabase
      .from("journal_entries")
      .insert({
        organization_id: ctx.organizationId,
        financial_year_id: ctx.financialYearId,
        entry_number: `JE-${input.billNumber}`,
        entry_date: input.billDate,
        entry_type: "purchase",
        status: "draft",
        source_type: "purchase_bill",
        source_id: bill.id,
        idempotency_key: `purchase_bill:${bill.id}`,
        currency_code: input.currencyCode,
        exchange_rate: toDbString(input.exchangeRate, 6),
        narration: `Purchase Bill ${input.billNumber}`,
        created_by: ctx.userId,
      })
      .select("id")
      .single();

    if (je) {
      await supabase.from("journal_entry_lines").insert(
        jeLines.map((l, idx) => ({
          organization_id: ctx.organizationId!,
          journal_entry_id: je.id,
          line_number: idx + 1,
          account_id: l.account_id,
          party_id: l.party_id ?? null,
          description: l.description,
          debit_fc: l.debit_base,
          credit_fc: l.credit_base,
          debit_base: l.debit_base,
          credit_base: l.credit_base,
        }))
      );
      await supabase.rpc("post_journal_entry", { p_entry_id: je.id, p_actor_id: ctx.userId });

      const unitCost = invDebit.div(D(input.quantity)).toDecimalPlaces(6).toFixed(6);
      await supabase.rpc("post_stock_movement", {
        p_org_id: ctx.organizationId,
        p_movement_date: input.billDate,
        p_product_id: input.productId,
        p_warehouse_id: input.warehouseId,
        p_movement_type: "purchase_in",
        p_quantity_delta: toDbString(input.quantity, 4),
        p_unit_cost: unitCost,
        p_total_cost: toDbString(invDebit, 4),
        p_source_type: "purchase_bill",
        p_source_id: bill.id,
        p_journal_entry_id: je.id,
        p_batch_number: null,
        p_expiry_date: null,
        p_notes: `Purchase Bill ${input.billNumber}`,
        p_actor_id: ctx.userId,
      });

      await supabase.from("tax_transactions").insert({
        organization_id: ctx.organizationId,
        financial_year_id: ctx.financialYearId,
        transaction_date: input.billDate,
        source_type: "purchase_bill",
        source_id: bill.id,
        document_number: input.billNumber,
        party_id: input.partyId,
        party_gstin: party?.gstin ?? null,
        supply_direction: "input",
        supply_category: input.isImport ? "import_goods" : "b2b",
        place_of_supply_state: supplierState,
        hsn_sac_code: input.hsnSacCode || null,
        tax_rate_percent: input.isImport ? 0 : Number(input.gstRatePercent),
        taxable_value_base: toDbString(goodsBase, 4),
        cgst_base: toDbString(cgst, 4),
        sgst_base: toDbString(sgst, 4),
        igst_base: toDbString(igst, 4),
        is_reverse_charge: Boolean(input.isReverseCharge),
        journal_entry_id: je.id,
      });

      await supabase
        .from("purchase_bills")
        .update({ status: "posted", journal_entry_id: je.id, posted_by: ctx.userId, posted_at: new Date().toISOString() })
        .eq("id", bill.id);
    }
  }

  revalidatePath("/purchases");
  revalidatePath("/inventory");
  revalidatePath("/accounting");
  revalidatePath("/gst");
  revalidatePath("/dashboard");
  return { success: true, billId: bill.id };
}

export async function recordCustomerReceiptAction(input: {
  receiptNumber: string;
  receiptDate: string;
  partyId: string;
  depositAccountId: string;
  paymentMethod: string;
  referenceNumber?: string;
  currencyCode: string;
  exchangeRate: string;
  amountFc: string;
  allocateInvoiceId?: string;
}) {
  const ctx = await getErpContext({ requireAuth: true });
  if (!ctx.organizationId || !ctx.financialYearId || !ctx.userId) {
    return { error: "Organization context missing." };
  }
  const supabase = await createServerSupabaseClient();
  if (!supabase) return { error: "Database not configured." };

  const amountBase = roundMoney(D(input.amountFc).times(D(input.exchangeRate)), 2);
  const accounts = await fetchOrganizationAccounts(ctx.organizationId);
  const arAccId = accounts.find((a) => a.code === SYSTEM_ACCOUNT_CODES.ACCOUNTS_RECEIVABLE)?.id;
  const fxGainId = accounts.find((a) => a.code === SYSTEM_ACCOUNT_CODES.REALISED_FX_GAIN)?.id;
  const fxLossId = accounts.find((a) => a.code === SYSTEM_ACCOUNT_CODES.REALISED_FX_LOSS)?.id;
  if (!arAccId) return { error: "Accounts Receivable system account missing." };

  let fxDiff = new Decimal(0);
  let arCreditBase = amountBase;

  if (input.allocateInvoiceId) {
    const { data: inv } = await supabase
      .from("sales_invoices")
      .select("exchange_rate, total_base, paid_base")
      .eq("id", input.allocateInvoiceId)
      .single();
    if (inv && D(inv.exchange_rate).gt(0) && input.currencyCode !== "INR") {
      const fx = computeRealisedFxGainLoss({
        direction: "receivable",
        foreignAmountSettled: input.amountFc,
        originalRate: String(inv.exchange_rate),
        settlementRate: input.exchangeRate,
      });
      fxDiff = D(fx.fxDifferenceBase);
      arCreditBase = D(fx.originalBase);
    }
  }

  const { data: je } = await supabase
    .from("journal_entries")
    .insert({
      organization_id: ctx.organizationId,
      financial_year_id: ctx.financialYearId,
      entry_number: `JE-${input.receiptNumber}`,
      entry_date: input.receiptDate,
      entry_type: "receipt",
      status: "draft",
      narration: `Customer Receipt ${input.receiptNumber}`,
      currency_code: input.currencyCode,
      exchange_rate: toDbString(input.exchangeRate, 6),
      created_by: ctx.userId,
    })
    .select("id")
    .single();

  if (!je) return { error: "Failed to create receipt journal." };

  const jeLines = [
    {
      organization_id: ctx.organizationId,
      journal_entry_id: je.id,
      line_number: 1,
      account_id: input.depositAccountId,
      party_id: null,
      description: `Receipt ${input.receiptNumber}`,
      debit_fc: toDbString(input.amountFc, 4),
      credit_fc: "0.0000",
      debit_base: toDbString(amountBase, 4),
      credit_base: "0.0000",
    },
    {
      organization_id: ctx.organizationId,
      journal_entry_id: je.id,
      line_number: 2,
      account_id: arAccId,
      party_id: input.partyId,
      description: `AR Settlement ${input.receiptNumber}`,
      debit_fc: "0.0000",
      credit_fc: toDbString(input.amountFc, 4),
      debit_base: "0.0000",
      credit_base: toDbString(arCreditBase, 4),
    },
  ];

  if (fxDiff.gt(0) && fxGainId) {
    jeLines.push({
      organization_id: ctx.organizationId,
      journal_entry_id: je.id,
      line_number: 3,
      account_id: fxGainId,
      party_id: null,
      description: "Realised FX Gain",
      debit_fc: "0.0000",
      credit_fc: "0.0000",
      debit_base: "0.0000",
      credit_base: toDbString(fxDiff, 4),
    });
  } else if (fxDiff.lt(0) && fxLossId) {
    jeLines.push({
      organization_id: ctx.organizationId,
      journal_entry_id: je.id,
      line_number: 3,
      account_id: fxLossId,
      party_id: null,
      description: "Realised FX Loss",
      debit_fc: "0.0000",
      credit_fc: "0.0000",
      debit_base: toDbString(fxDiff.abs(), 4),
      credit_base: "0.0000",
    });
  }

  await supabase.from("journal_entry_lines").insert(jeLines);
  const { error: postErr } = await supabase.rpc("post_journal_entry", {
    p_entry_id: je.id,
    p_actor_id: ctx.userId,
  });
  if (postErr) return { error: postErr.message };

  const { data: rec } = await supabase
    .from("receipts")
    .insert({
      organization_id: ctx.organizationId,
      financial_year_id: ctx.financialYearId,
      receipt_number: input.receiptNumber,
      receipt_date: input.receiptDate,
      party_id: input.partyId,
      deposit_account_id: input.depositAccountId,
      payment_method: input.paymentMethod,
      reference_number: input.referenceNumber || null,
      currency_code: input.currencyCode,
      exchange_rate: toDbString(input.exchangeRate, 6),
      amount_fc: toDbString(input.amountFc, 4),
      amount_base: toDbString(amountBase, 4),
      unallocated_base: input.allocateInvoiceId ? "0.0000" : toDbString(amountBase, 4),
      status: "posted",
      journal_entry_id: je.id,
      created_by: ctx.userId,
    })
    .select("id")
    .single();

  if (rec && input.allocateInvoiceId) {
    await supabase.from("payment_allocations").insert({
      organization_id: ctx.organizationId,
      allocation_date: input.receiptDate,
      receipt_id: rec.id,
      sales_invoice_id: input.allocateInvoiceId,
      allocated_fc: toDbString(input.amountFc, 4),
      allocated_base: toDbString(arCreditBase, 4),
      realised_fx_diff_base: toDbString(fxDiff, 4),
    });

    const { data: inv } = await supabase
      .from("sales_invoices")
      .select("paid_base")
      .eq("id", input.allocateInvoiceId)
      .single();
    const newPaid = D(inv?.paid_base ?? "0").plus(arCreditBase);
    await supabase
      .from("sales_invoices")
      .update({ paid_base: toDbString(newPaid, 4) })
      .eq("id", input.allocateInvoiceId);
  }

  revalidatePath("/sales");
  revalidatePath("/banking");
  revalidatePath("/accounting");
  revalidatePath("/dashboard");
  return { success: true };
}

export async function createAndPostExpenseAction(raw: unknown) {
  const ctx = await getErpContext({ requireAuth: true });
  if (!ctx.organizationId || !ctx.financialYearId || !ctx.userId) {
    return { error: "Organization context missing." };
  }

  const parsed = expenseSchema.safeParse(raw);
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Invalid expense input." };
  }

  const supabase = await createServerSupabaseClient();
  if (!supabase) return { error: "Database not configured." };

  const d = parsed.data;
  const amount = roundMoney(D(d.amountFc), 2);
  const gst = computeGstLine(
    {
      description: d.category,
      quantity: "1",
      rateFc: amount.toFixed(2),
      gstRatePercent: d.gstRatePercent,
    },
    { companyStateCode: "27", placeOfSupplyStateCode: "27" }
  );
  const totalBase = D(gst.lineTotalBase);

  const accounts = await fetchOrganizationAccounts(ctx.organizationId);
  const apId = accounts.find((a) => a.code === SYSTEM_ACCOUNT_CODES.ACCOUNTS_PAYABLE)?.id;
  const cgstId = accounts.find((a) => a.code === SYSTEM_ACCOUNT_CODES.INPUT_CGST)?.id;
  const sgstId = accounts.find((a) => a.code === SYSTEM_ACCOUNT_CODES.INPUT_SGST)?.id;
  const cashId = accounts.find((a) => a.code === SYSTEM_ACCOUNT_CODES.CASH)?.id;

  const creditAccountId = d.paymentStatus === "paid" ? d.paymentAccountId || cashId : apId;
  if (!creditAccountId) return { error: "Payment or Payable account missing." };

  const { data: exp, error: expErr } = await supabase
    .from("expenses")
    .insert({
      organization_id: ctx.organizationId,
      financial_year_id: ctx.financialYearId,
      expense_number: d.expenseNumber,
      expense_date: d.expenseDate,
      party_id: d.partyId || null,
      expense_account_id: d.expenseAccountId,
      payment_account_id: creditAccountId,
      category: d.category,
      payment_status: d.paymentStatus,
      amount_fc: toDbString(amount, 4),
      cgst_base: toDbString(gst.cgstBase, 4),
      sgst_base: toDbString(gst.sgstBase, 4),
      total_base: toDbString(totalBase, 4),
      status: "draft",
      notes: d.notes || null,
      created_by: ctx.userId,
    })
    .select("id")
    .single();

  if (expErr || !exp) return { error: expErr?.message ?? "Failed to save expense." };

  const { data: je } = await supabase
    .from("journal_entries")
    .insert({
      organization_id: ctx.organizationId,
      financial_year_id: ctx.financialYearId,
      entry_number: `JE-${d.expenseNumber}`,
      entry_date: d.expenseDate,
      entry_type: "expense",
      status: "draft",
      source_type: "expense",
      source_id: exp.id,
      narration: `Expense ${d.expenseNumber} (${d.category})`,
      created_by: ctx.userId,
    })
    .select("id")
    .single();

  if (je) {
    const lines = [
      {
        organization_id: ctx.organizationId,
        journal_entry_id: je.id,
        line_number: 1,
        account_id: d.expenseAccountId,
        description: d.category,
        debit_fc: toDbString(amount, 4),
        credit_fc: "0.0000",
        debit_base: toDbString(amount, 4),
        credit_base: "0.0000",
      },
      {
        organization_id: ctx.organizationId,
        journal_entry_id: je.id,
        line_number: 2,
        account_id: creditAccountId,
        description: `Settlement ${d.expenseNumber}`,
        debit_fc: "0.0000",
        credit_fc: toDbString(totalBase, 4),
        debit_base: "0.0000",
        credit_base: toDbString(totalBase, 4),
      },
    ];
    if (D(gst.cgstBase).gt(0) && cgstId) {
      lines.push({
        organization_id: ctx.organizationId,
        journal_entry_id: je.id,
        line_number: 3,
        account_id: cgstId,
        description: "Input CGST",
        debit_fc: toDbString(gst.cgstBase, 4),
        credit_fc: "0.0000",
        debit_base: toDbString(gst.cgstBase, 4),
        credit_base: "0.0000",
      });
    }
    if (D(gst.sgstBase).gt(0) && sgstId) {
      lines.push({
        organization_id: ctx.organizationId,
        journal_entry_id: je.id,
        line_number: 4,
        account_id: sgstId,
        description: "Input SGST",
        debit_fc: toDbString(gst.sgstBase, 4),
        credit_fc: "0.0000",
        debit_base: toDbString(gst.sgstBase, 4),
        credit_base: "0.0000",
      });
    }

    await supabase.from("journal_entry_lines").insert(lines);
    await supabase.rpc("post_journal_entry", { p_entry_id: je.id, p_actor_id: ctx.userId });
    await supabase
      .from("expenses")
      .update({ status: "posted", journal_entry_id: je.id })
      .eq("id", exp.id);
  }

  revalidatePath("/expenses");
  revalidatePath("/accounting");
  revalidatePath("/dashboard");
  return { success: true };
}

export async function postStockAdjustmentAction(input: {
  movementDate: string;
  productId: string;
  warehouseId: string;
  adjustmentKind: "opening" | "adjustment_in" | "adjustment_out";
  quantity: string;
  unitCost: string;
  batchNumber?: string;
  expiryDate?: string;
  notes?: string;
}) {
  const ctx = await getErpContext({ requireAuth: true });
  if (!ctx.organizationId || !ctx.financialYearId || !ctx.userId) {
    return { error: "Organization context missing." };
  }
  const supabase = await createServerSupabaseClient();
  if (!supabase) return { error: "Database not configured." };

  const qty = D(input.quantity);
  const uCost = D(input.unitCost);
  const totalCost = roundMoney(qty.times(uCost), 2);
  const isOut = input.adjustmentKind === "adjustment_out";

  const accounts = await fetchOrganizationAccounts(ctx.organizationId);
  const invAcc = accounts.find((a) => a.code === SYSTEM_ACCOUNT_CODES.INVENTORY)?.id;
  const adjAcc = accounts.find((a) => a.code === SYSTEM_ACCOUNT_CODES.INVENTORY_ADJUSTMENT)?.id;
  const capAcc = accounts.find((a) => a.code === SYSTEM_ACCOUNT_CODES.OWNER_CAPITAL)?.id;

  const counterAcc = input.adjustmentKind === "opening" ? capAcc : adjAcc;
  if (!invAcc || !counterAcc) return { error: "Inventory or adjustment account missing." };

  const { data: je } = await supabase
    .from("journal_entries")
    .insert({
      organization_id: ctx.organizationId,
      financial_year_id: ctx.financialYearId,
      entry_number: `JE-STK-${Date.now().toString().slice(-6)}`,
      entry_date: input.movementDate,
      entry_type: input.adjustmentKind === "opening" ? "opening" : "stock_adjustment",
      status: "draft",
      narration: input.notes || `Stock ${input.adjustmentKind}`,
      created_by: ctx.userId,
    })
    .select("id")
    .single();

  if (!je) return { error: "Failed to create stock journal." };

  await supabase.from("journal_entry_lines").insert([
    {
      organization_id: ctx.organizationId,
      journal_entry_id: je.id,
      line_number: 1,
      account_id: invAcc,
      description: `Stock ${input.adjustmentKind}`,
      debit_fc: isOut ? "0.0000" : toDbString(totalCost, 4),
      credit_fc: isOut ? toDbString(totalCost, 4) : "0.0000",
      debit_base: isOut ? "0.0000" : toDbString(totalCost, 4),
      credit_base: isOut ? toDbString(totalCost, 4) : "0.0000",
    },
    {
      organization_id: ctx.organizationId,
      journal_entry_id: je.id,
      line_number: 2,
      account_id: counterAcc,
      description: `Stock Offset ${input.adjustmentKind}`,
      debit_fc: isOut ? toDbString(totalCost, 4) : "0.0000",
      credit_fc: isOut ? "0.0000" : toDbString(totalCost, 4),
      debit_base: isOut ? toDbString(totalCost, 4) : "0.0000",
      credit_base: isOut ? "0.0000" : toDbString(totalCost, 4),
    },
  ]);

  const { error: postErr } = await supabase.rpc("post_journal_entry", {
    p_entry_id: je.id,
    p_actor_id: ctx.userId,
  });
  if (postErr) return { error: postErr.message };

  const { error: smErr } = await supabase.rpc("post_stock_movement", {
    p_org_id: ctx.organizationId,
    p_movement_date: input.movementDate,
    p_product_id: input.productId,
    p_warehouse_id: input.warehouseId,
    p_movement_type: input.adjustmentKind,
    p_quantity_delta: isOut ? `-${toDbString(qty, 4)}` : toDbString(qty, 4),
    p_unit_cost: uCost.toFixed(6),
    p_total_cost: isOut ? `-${toDbString(totalCost, 4)}` : toDbString(totalCost, 4),
    p_source_type: "stock_adjustment",
    p_source_id: je.id,
    p_journal_entry_id: je.id,
    p_batch_number: input.batchNumber || null,
    p_expiry_date: input.expiryDate || null,
    p_notes: input.notes || null,
    p_actor_id: ctx.userId,
  });

  if (smErr) return { error: smErr.message };

  revalidatePath("/inventory");
  revalidatePath("/accounting");
  revalidatePath("/dashboard");
  return { success: true };
}
