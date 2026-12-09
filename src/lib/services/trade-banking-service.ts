"use server";

import { revalidatePath } from "next/cache";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { getErpContext, invalidateErpOrgContextCache } from "./auth-context";
import { fetchOrganizationAccounts } from "./erp-data";
import { allocateLandedCosts, type AllocationMethod } from "@/lib/trade/engine";
import { parseBankStatementCsv, type BankCsvMapping } from "@/lib/banking/engine";
import { INDIAN_STATES, SYSTEM_ACCOUNT_CODES } from "@/lib/constants/india";
import { companySettingsSchema } from "@/lib/validators/schemas";
import { D, roundMoney, toDbString } from "@/lib/utils/decimal";

export async function createImportShipmentAction(input: {
  shipmentNumber: string;
  supplierId: string;
  supplierCountry: string;
  incoterm: string;
  currencyCode: string;
  exchangeRate: string;
  portOfLoading: string;
  portOfDestination: string;
  purchaseBillId?: string;
  goodsValueFc: string;
  eta?: string;
}) {
  const ctx = await getErpContext({ requireAuth: true });
  if (!ctx.organizationId || !ctx.financialYearId || !ctx.userId) {
    return { error: "Organization context missing." };
  }
  const supabase = await createServerSupabaseClient();
  if (!supabase) return { error: "Database not configured." };

  const goodsBase = roundMoney(D(input.goodsValueFc).times(D(input.exchangeRate)), 2);

  const { data, error } = await supabase
    .from("import_shipments")
    .insert({
      organization_id: ctx.organizationId,
      financial_year_id: ctx.financialYearId,
      shipment_number: input.shipmentNumber,
      supplier_id: input.supplierId,
      supplier_country: input.supplierCountry,
      incoterm: input.incoterm,
      currency_code: input.currencyCode,
      exchange_rate: toDbString(input.exchangeRate, 6),
      port_of_loading: input.portOfLoading,
      port_of_destination: input.portOfDestination,
      purchase_bill_id: input.purchaseBillId || null,
      goods_value_fc: toDbString(input.goodsValueFc, 4),
      goods_value_base: toDbString(goodsBase, 4),
      eta: input.eta || null,
      created_by: ctx.userId,
    })
    .select("id")
    .single();

  if (error) return { error: error.message };
  revalidatePath("/import-export");
  return { success: true, shipmentId: data?.id };
}

export async function createExportShipmentAction(input: {
  shipmentNumber: string;
  customerId: string;
  destinationCountry: string;
  incoterm: string;
  currencyCode: string;
  exchangeRate: string;
  portOfLoading: string;
  portOfDestination: string;
  salesInvoiceId?: string;
  exportValueFc: string;
  freightBase?: string;
  insuranceBase?: string;
  eta?: string;
}) {
  const ctx = await getErpContext({ requireAuth: true });
  if (!ctx.organizationId || !ctx.financialYearId || !ctx.userId) {
    return { error: "Organization context missing." };
  }
  const supabase = await createServerSupabaseClient();
  if (!supabase) return { error: "Database not configured." };

  const valueBase = roundMoney(D(input.exportValueFc).times(D(input.exchangeRate)), 2);

  const { error } = await supabase.from("export_shipments").insert({
    organization_id: ctx.organizationId,
    financial_year_id: ctx.financialYearId,
    shipment_number: input.shipmentNumber,
    customer_id: input.customerId,
    destination_country: input.destinationCountry,
    incoterm: input.incoterm,
    currency_code: input.currencyCode,
    exchange_rate: toDbString(input.exchangeRate, 6),
    port_of_loading: input.portOfLoading,
    port_of_destination: input.portOfDestination,
    sales_invoice_id: input.salesInvoiceId || null,
    export_value_fc: toDbString(input.exportValueFc, 4),
    export_value_base: toDbString(valueBase, 4),
    freight_base: toDbString(input.freightBase ?? "0", 4),
    insurance_base: toDbString(input.insuranceBase ?? "0", 4),
    eta: input.eta || null,
    created_by: ctx.userId,
  });

  if (error) return { error: error.message };
  revalidatePath("/import-export");
  return { success: true };
}

export async function addImportShipmentCostAndAllocateAction(input: {
  importShipmentId: string;
  costType: string;
  currencyCode: string;
  exchangeRate: string;
  amountFc: string;
  allocationMethod: AllocationMethod;
}) {
  const ctx = await getErpContext({ requireAuth: true });
  if (!ctx.organizationId || !ctx.financialYearId || !ctx.userId) {
    return { error: "Organization context missing." };
  }
  const supabase = await createServerSupabaseClient();
  if (!supabase) return { error: "Database not configured." };

  const amountBase = roundMoney(D(input.amountFc).times(D(input.exchangeRate)), 2);

  const { error: costErr } = await supabase.from("shipment_costs").insert({
    organization_id: ctx.organizationId,
    import_shipment_id: input.importShipmentId,
    cost_type: input.costType,
    currency_code: input.currencyCode,
    exchange_rate: toDbString(input.exchangeRate, 6),
    amount_fc: toDbString(input.amountFc, 4),
    amount_base: toDbString(amountBase, 4),
    is_capitalized_to_inventory: true,
  });
  if (costErr) return { error: costErr.message };

  const { data: shipment } = await supabase
    .from("import_shipments")
    .select("id, shipment_number, purchase_bill_id, total_landed_costs_base")
    .eq("id", input.importShipmentId)
    .single();

  if (shipment) {
    const newTotalCosts = D(shipment.total_landed_costs_base).plus(amountBase);
    await supabase
      .from("import_shipments")
      .update({
        total_landed_costs_base: toDbString(newTotalCosts, 4),
        allocation_method: input.allocationMethod,
      })
      .eq("id", shipment.id);

    // If linked to a posted purchase bill, allocate & post landed_cost_adj into inventory & GL
    if (shipment.purchase_bill_id && amountBase.gt(0)) {
      const { data: billItems } = await supabase
        .from("purchase_bill_items")
        .select("id, product_id, warehouse_id, quantity, line_total_base, products(weight_kg, volume_cbm)")
        .eq("purchase_bill_id", shipment.purchase_bill_id);

      const validItems = (billItems ?? []).filter((i) => i.product_id && i.warehouse_id);
      if (validItems.length > 0) {
        const allocations = allocateLandedCosts(
          validItems.map((i) => {
            const p = Array.isArray(i.products) ? i.products[0] : i.products;
            return {
              purchaseBillItemId: i.id,
              productId: i.product_id!,
              warehouseId: i.warehouse_id!,
              quantity: String(i.quantity),
              goodsValueBase: String(i.line_total_base),
              weightKg: String(p?.weight_kg ?? "1"),
              volumeCbm: String(p?.volume_cbm ?? "1"),
            };
          }),
          amountBase.toFixed(2),
          input.allocationMethod
        );

        const accounts = await fetchOrganizationAccounts(ctx.organizationId);
        const invAcc = accounts.find((a) => a.code === SYSTEM_ACCOUNT_CODES.INVENTORY)?.id;
        const clearingAcc = accounts.find((a) => a.code === SYSTEM_ACCOUNT_CODES.LANDED_COST_CLEARING)?.id;

        if (invAcc && clearingAcc) {
          const today = new Date().toISOString().slice(0, 10);
          const { data: je } = await supabase
            .from("journal_entries")
            .insert({
              organization_id: ctx.organizationId,
              financial_year_id: ctx.financialYearId,
              entry_number: `JE-LC-${Date.now().toString().slice(-6)}`,
              entry_date: today,
              entry_type: "landed_cost",
              status: "draft",
              narration: `Landed Cost Capitalization (${shipment.shipment_number} - ${input.costType})`,
              created_by: ctx.userId,
            })
            .select("id")
            .single();

          if (je) {
            await supabase.from("journal_entry_lines").insert([
              {
                organization_id: ctx.organizationId,
                journal_entry_id: je.id,
                line_number: 1,
                account_id: invAcc,
                description: `Landed cost ${input.costType}`,
                debit_fc: toDbString(amountBase, 4),
                credit_fc: "0.0000",
                debit_base: toDbString(amountBase, 4),
                credit_base: "0.0000",
              },
              {
                organization_id: ctx.organizationId,
                journal_entry_id: je.id,
                line_number: 2,
                account_id: clearingAcc,
                description: `Landed cost clearing ${input.costType}`,
                debit_fc: "0.0000",
                credit_fc: toDbString(amountBase, 4),
                debit_base: "0.0000",
                credit_base: toDbString(amountBase, 4),
              },
            ]);
            await supabase.rpc("post_journal_entry", { p_entry_id: je.id, p_actor_id: ctx.userId });

            for (const alloc of allocations) {
              const { data: smId } = await supabase.rpc("post_stock_movement", {
                p_org_id: ctx.organizationId,
                p_movement_date: today,
                p_product_id: alloc.productId,
                p_warehouse_id: alloc.warehouseId,
                p_movement_type: "landed_cost_adj",
                p_quantity_delta: "0",
                p_unit_cost: "0",
                p_total_cost: toDbString(alloc.allocatedCostBase, 4),
                p_source_type: "import_shipment",
                p_source_id: shipment.id,
                p_journal_entry_id: je.id,
                p_batch_number: null,
                p_expiry_date: null,
                p_notes: `Landed cost allocation (${input.allocationMethod})`,
                p_actor_id: ctx.userId,
              });

              await supabase.from("landed_cost_allocations").insert({
                organization_id: ctx.organizationId,
                import_shipment_id: shipment.id,
                purchase_bill_item_id: alloc.purchaseBillItemId,
                product_id: alloc.productId,
                warehouse_id: alloc.warehouseId,
                allocation_method: input.allocationMethod,
                allocation_basis_value: alloc.basisValue,
                allocation_ratio: alloc.allocationRatio,
                allocated_cost_base: toDbString(alloc.allocatedCostBase, 4),
                stock_movement_id: smId ?? null,
              });
            }
          }
        }
      }
    }
  }

  revalidatePath("/import-export");
  revalidatePath("/inventory");
  revalidatePath("/accounting");
  return { success: true };
}

export async function saveExchangeRateAction(input: {
  fromCurrency: string;
  toCurrency: string;
  rate: string;
  effectiveDate: string;
}) {
  const ctx = await getErpContext({ requireAuth: true });
  if (!ctx.organizationId || !ctx.userId) return { error: "Organization context missing." };
  const supabase = await createServerSupabaseClient();
  if (!supabase) return { error: "Database not configured." };

  const { error } = await supabase.from("exchange_rates").insert({
    organization_id: ctx.organizationId,
    from_currency: input.fromCurrency.toUpperCase(),
    to_currency: input.toCurrency.toUpperCase(),
    rate: toDbString(input.rate, 6),
    effective_date: input.effectiveDate,
    source: "manual",
    created_by: ctx.userId,
  });

  if (error) return { error: error.message };
  revalidatePath("/import-export");
  revalidatePath("/settings");
  return { success: true };
}

export async function createBankAccountAction(input: {
  accountName: string;
  bankName: string;
  accountNumberMasked: string;
  ifscCode?: string;
  accountKind: "bank" | "cash" | "ee_fc" | "od_cc";
  currencyCode: string;
  linkedLedgerAccountId: string;
}) {
  const ctx = await getErpContext({ requireAuth: true });
  if (!ctx.organizationId) return { error: "Organization context missing." };
  const supabase = await createServerSupabaseClient();
  if (!supabase) return { error: "Database not configured." };

  const { error } = await supabase.from("bank_accounts").insert({
    organization_id: ctx.organizationId,
    account_id: input.linkedLedgerAccountId,
    account_kind: input.accountKind,
    account_name: input.accountName,
    bank_name: input.bankName,
    account_number_masked: input.accountNumberMasked,
    ifsc_code: input.ifscCode || null,
    currency_code: input.currencyCode,
  });

  if (error) return { error: error.message };
  revalidatePath("/banking");
  return { success: true };
}

export async function importBankStatementCsvAction(input: {
  bankAccountId: string;
  statementStartDate: string;
  statementEndDate: string;
  closingBalance: string;
  csvText: string;
  mapping: BankCsvMapping;
}) {
  const ctx = await getErpContext({ requireAuth: true });
  if (!ctx.organizationId || !ctx.userId) return { error: "Organization context missing." };
  const supabase = await createServerSupabaseClient();
  if (!supabase) return { error: "Database not configured." };

  const parsed = parseBankStatementCsv(input.csvText, input.mapping);
  if (parsed.length === 0) return { error: "No statement lines parsed from CSV." };

  const { data: rec, error: recErr } = await supabase
    .from("bank_reconciliations")
    .insert({
      organization_id: ctx.organizationId,
      bank_account_id: input.bankAccountId,
      statement_start_date: input.statementStartDate,
      statement_end_date: input.statementEndDate,
      closing_statement_balance: toDbString(input.closingBalance, 4),
      created_by: ctx.userId,
    })
    .select("id")
    .single();

  if (recErr || !rec) return { error: recErr?.message ?? "Failed to create reconciliation." };

  const { error: linesErr } = await supabase.from("bank_statement_lines").insert(
    parsed.map((line) => ({
      organization_id: ctx.organizationId!,
      reconciliation_id: rec.id,
      bank_account_id: input.bankAccountId,
      txn_date: line.txnDate,
      description: line.description,
      reference_no: line.referenceNo || null,
      debit_amount: toDbString(line.debitAmount, 4),
      credit_amount: toDbString(line.creditAmount, 4),
      running_balance: line.runningBalance ? toDbString(line.runningBalance, 4) : null,
      line_hash: line.lineHash,
      match_status: line.isDuplicateInBatch ? "duplicate" : "unmatched",
    }))
  );

  if (linesErr) return { error: linesErr.message };
  revalidatePath("/banking");
  return { success: true, count: parsed.length };
}

export async function updateCompanySettingsAction(raw: unknown) {
  const ctx = await getErpContext({ requireAuth: true });
  if (!ctx.organizationId) return { error: "Organization context missing." };

  const parsed = companySettingsSchema.safeParse(raw);
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Invalid company settings." };
  }

  const input = parsed.data;
  if (input.gstin && input.gstin.slice(0, 2) !== input.stateCode) {
    return {
      error: `GSTIN state prefix (${input.gstin.slice(0, 2)}) does not match Home State (${input.stateCode}).`,
    };
  }
  if (input.gstin && input.pan && input.gstin.slice(2, 12) !== input.pan) {
    return {
      error: `PAN embedded in GSTIN (${input.gstin.slice(2, 12)}) does not match entered PAN (${input.pan}).`,
    };
  }

  const supabase = await createServerSupabaseClient();
  if (!supabase) return { error: "Database not configured." };

  const stateName =
    INDIAN_STATES.find((s) => s.code === input.stateCode)?.name ?? "Maharashtra";

  const [{ error: cErr }, { error: aErr }] = await Promise.all([
    supabase
      .from("company_settings")
      .update({
        company_name: input.companyName,
        trade_name: input.tradeName || null,
        gstin: input.gstin || null,
        pan: input.pan || null,
        iec_code: input.iecCode || null,
        state_code: input.stateCode,
        state_name: stateName,
        address_line1: input.addressLine1 || null,
        city: input.city || null,
        postal_code: input.postalCode || null,
        email: input.email || null,
        phone: input.phone || null,
        bank_name: input.bankName || null,
        bank_account_number: input.bankAccountNumber || null,
        bank_ifsc: input.bankIfsc || null,
        bank_swift: input.bankSwift || null,
        invoice_footer: input.invoiceFooter,
      })
      .eq("organization_id", ctx.organizationId),
    supabase
      .from("application_settings")
      .update({
        accounting_basis: input.accountingBasis,
        allow_negative_stock: input.allowNegativeStock,
      })
      .eq("organization_id", ctx.organizationId),
  ]);

  if (cErr || aErr) return { error: cErr?.message ?? aErr?.message };
  invalidateErpOrgContextCache(ctx.organizationId);
  revalidatePath("/settings");
  revalidatePath("/dashboard");
  return { success: true };
}
