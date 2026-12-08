import { z } from "zod";

export const partySchema = z.object({
  code: z.string().trim().min(2).max(32),
  partyType: z.enum(["customer", "supplier", "both", "transporter", "customs_agent", "service_provider"]),
  name: z.string().trim().min(2).max(120),
  companyName: z.string().trim().max(160).optional().default(""),
  contactPerson: z.string().trim().max(100).optional().default(""),
  email: z.string().trim().email().optional().or(z.literal("")),
  phone: z.string().trim().max(32).optional().default(""),
  gstin: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/, "Invalid 15-character GSTIN")
    .optional()
    .or(z.literal("")),
  pan: z.string().trim().toUpperCase().max(10).optional().default(""),
  stateCode: z.string().trim().max(2).optional().default("27"),
  country: z.string().trim().min(2).default("India"),
  currencyCode: z.string().trim().length(3).default("INR"),
  paymentTermsDays: z.coerce.number().int().min(0).max(365).default(30),
  creditLimit: z.string().default("0"),
  openingBalance: z.string().default("0"),
  openingBalanceType: z.enum(["debit", "credit"]).default("debit"),
});

export const productSchema = z.object({
  sku: z.string().trim().min(2).max(64),
  name: z.string().trim().min(2).max(160),
  productType: z.enum(["goods", "service"]).default("goods"),
  hsnSacCode: z.string().trim().max(16).optional().default(""),
  unitId: z.string().uuid(),
  categoryId: z.string().uuid().optional().or(z.literal("")),
  defaultTaxRateId: z.string().uuid().optional().or(z.literal("")),
  purchasePrice: z.string().default("0"),
  salesPrice: z.string().default("0"),
  reorderLevel: z.string().default("0"),
  weightKg: z.string().default("0"),
  volumeCbm: z.string().default("0"),
  trackInventory: z.boolean().default(true),
  trackBatches: z.boolean().default(false),
  trackExpiry: z.boolean().default(false),
});

export const journalEntrySchema = z.object({
  entryNumber: z.string().trim().min(2).max(64),
  entryDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  entryType: z.enum([
    "standard",
    "opening",
    "contra",
    "adjustment",
    "reversal",
    "closing",
  ]),
  narration: z.string().trim().min(3).max(500),
  lines: z
    .array(
      z.object({
        accountId: z.string().uuid(),
        partyId: z.string().uuid().optional().nullable(),
        description: z.string().trim().max(240).optional().default(""),
        debitBase: z.string(),
        creditBase: z.string(),
      })
    )
    .min(2),
});

export const invoiceItemSchema = z.object({
  productId: z.string().uuid().optional().nullable(),
  warehouseId: z.string().uuid().optional().nullable(),
  description: z.string().trim().min(1),
  hsnSacCode: z.string().trim().optional().default(""),
  quantity: z.string(),
  unitCode: z.string().trim().default("KG"),
  rateFc: z.string(),
  discountFc: z.string().default("0"),
  gstRatePercent: z.string().default("0"),
});

export const salesInvoiceSchema = z.object({
  invoiceNumber: z.string().trim().min(2).max(64),
  documentType: z.enum(["invoice", "export_invoice", "credit_note", "sales_return"]).default("invoice"),
  invoiceDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  dueDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().or(z.literal("")),
  partyId: z.string().uuid(),
  placeOfSupplyState: z.string().trim().max(2).default("27"),
  isExport: z.boolean().default(false),
  exportType: z.enum(["lut_zero_rated", "with_igst"]).optional(),
  currencyCode: z.string().length(3).default("INR"),
  exchangeRate: z.string().default("1"),
  notes: z.string().max(1000).optional().default(""),
  items: z.array(invoiceItemSchema).min(1),
});

export const expenseSchema = z.object({
  expenseNumber: z.string().trim().min(2).max(64),
  expenseDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  partyId: z.string().uuid().optional().or(z.literal("")),
  expenseAccountId: z.string().uuid(),
  paymentAccountId: z.string().uuid().optional().or(z.literal("")),
  category: z.string().trim().min(2).max(80),
  paymentStatus: z.enum(["paid", "unpaid"]).default("paid"),
  amountFc: z.string(),
  gstRatePercent: z.string().default("0"),
  notes: z.string().max(500).optional().default(""),
});
