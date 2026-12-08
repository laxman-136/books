import { z } from "zod";

export const GSTIN_REGEX = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/;
export const PAN_REGEX = /^[A-Z]{5}[0-9]{4}[A-Z]{1}$/;
export const IEC_REGEX = /^([0-9]{10}|[A-Z]{5}[0-9]{4}[A-Z]{1})$/;
export const IFSC_REGEX = /^[A-Z]{4}0[A-Z0-9]{6}$/;
export const SWIFT_REGEX = /^[A-Z]{4}[A-Z]{2}[A-Z0-9]{2}([A-Z0-9]{3})?$/;
export const BANK_ACCOUNT_REGEX = /^[0-9]{9,18}$/;
export const HSN_SAC_REGEX = /^[0-9]{4,8}$/;
export const INDIAN_PIN_REGEX = /^[1-9][0-9]{5}$/;

export const companySettingsSchema = z.object({
  companyName: z.string().trim().min(2, "Company Legal Name is required").max(160),
  tradeName: z.string().trim().max(160).optional().default(""),
  gstin: z
    .string()
    .trim()
    .toUpperCase()
    .regex(GSTIN_REGEX, "GSTIN must be 15 characters (e.g. 27AAACN1234F1Z5)")
    .optional()
    .or(z.literal("")),
  pan: z
    .string()
    .trim()
    .toUpperCase()
    .regex(PAN_REGEX, "PAN must be 10 characters: 5 letters, 4 digits, 1 letter (e.g. AAACN1234F)")
    .optional()
    .or(z.literal("")),
  iecCode: z
    .string()
    .trim()
    .toUpperCase()
    .regex(IEC_REGEX, "IEC must be 10 characters (10-digit DGFT IEC or 10-char PAN-based IEC)")
    .optional()
    .or(z.literal("")),
  stateCode: z.string().trim().length(2, "Select a valid GST state"),
  addressLine1: z.string().trim().max(240).optional().default(""),
  city: z.string().trim().max(100).optional().default(""),
  postalCode: z
    .string()
    .trim()
    .regex(INDIAN_PIN_REGEX, "Postal / PIN code must be 6 digits (e.g. 400001)")
    .optional()
    .or(z.literal("")),
  email: z.string().trim().email("Enter a valid email address").optional().or(z.literal("")),
  phone: z
    .string()
    .trim()
    .regex(/^\+?[0-9\s-]{7,22}$/, "Enter a valid phone number (7-15 digits)")
    .optional()
    .or(z.literal("")),
  bankName: z.string().trim().max(120).optional().default(""),
  bankAccountNumber: z
    .string()
    .trim()
    .regex(BANK_ACCOUNT_REGEX, "Bank Account # must be 9 to 18 digits")
    .optional()
    .or(z.literal("")),
  bankIfsc: z
    .string()
    .trim()
    .toUpperCase()
    .regex(IFSC_REGEX, "IFSC must be 11 characters: 4 letters + '0' + 6 chars (e.g. HDFC0001234)")
    .optional()
    .or(z.literal("")),
  bankSwift: z
    .string()
    .trim()
    .toUpperCase()
    .regex(SWIFT_REGEX, "SWIFT/BIC must be 8 or 11 characters (e.g. HDFCINBB)")
    .optional()
    .or(z.literal("")),
  invoiceFooter: z.string().trim().max(400).optional().default(""),
  accountingBasis: z.enum(["accrual", "cash"]).default("accrual"),
  allowNegativeStock: z.boolean().default(false),
});

const nonNegativeDecimalString = (fieldName: string) =>
  z
    .string()
    .trim()
    .refine((v) => v === "" || (/^\d+(\.\d{1,6})?$/.test(v) && Number(v) >= 0), {
      message: `${fieldName} must be a non-negative number`,
    });

export const partySchema = z.object({
  code: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z0-9_-]{2,32}$/, "Party Code must be 2–32 alphanumeric characters (A-Z, 0-9, -, _)"),
  partyType: z.enum(["customer", "supplier", "both", "transporter", "customs_agent", "service_provider"]),
  name: z
    .string()
    .trim()
    .min(2, "Party Name must be at least 2 characters")
    .max(120, "Party Name cannot exceed 120 characters"),
  companyName: z.string().trim().max(160).optional().default(""),
  contactPerson: z.string().trim().max(100).optional().default(""),
  email: z.string().trim().email("Enter a valid email address").optional().or(z.literal("")),
  phone: z
    .string()
    .trim()
    .regex(/^\+?[0-9\s-]{7,22}$/, "Phone must be 7–15 digits with country code")
    .optional()
    .or(z.literal("")),
  gstin: z
    .string()
    .trim()
    .toUpperCase()
    .regex(GSTIN_REGEX, "GSTIN must be 15 characters (e.g. 27AAACN1234F1Z5)")
    .optional()
    .or(z.literal("")),
  pan: z
    .string()
    .trim()
    .toUpperCase()
    .regex(PAN_REGEX, "PAN must be 10 characters: 5 letters, 4 digits, 1 letter (e.g. AAACN1234F)")
    .optional()
    .or(z.literal("")),
  stateCode: z.string().trim().length(2, "Select a valid state").optional().default("27"),
  stateName: z.string().trim().max(100).optional().default(""),
  country: z.string().trim().min(2, "Country is required").max(80).default("India"),
  currencyCode: z.string().trim().length(3, "Currency must be 3-letter ISO code").default("INR"),
  paymentTermsDays: z.coerce.number().int().min(0, "Payment terms cannot be negative").max(365, "Payment terms cannot exceed 365 days").default(30),
  creditLimit: nonNegativeDecimalString("Credit Limit").default("0"),
  openingBalance: nonNegativeDecimalString("Opening Balance").default("0"),
  openingBalanceType: z.enum(["debit", "credit"]).default("debit"),
});

export const productSchema = z.object({
  sku: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z0-9_-]{2,64}$/, "SKU must be 2–64 alphanumeric characters (A-Z, 0-9, -, _)"),
  name: z
    .string()
    .trim()
    .min(2, "Product Name must be at least 2 characters")
    .max(160, "Product Name cannot exceed 160 characters"),
  productType: z.enum(["goods", "service"]).default("goods"),
  hsnSacCode: z
    .string()
    .trim()
    .regex(HSN_SAC_REGEX, "HSN/SAC code must be 4 to 8 numeric digits")
    .optional()
    .or(z.literal("")),
  unitId: z.string().uuid("Select a valid Unit of Measurement"),
  categoryId: z.string().uuid().optional().or(z.literal("")),
  defaultTaxRateId: z.string().uuid().optional().or(z.literal("")),
  purchasePrice: nonNegativeDecimalString("Default Purchase Price").default("0"),
  salesPrice: nonNegativeDecimalString("Default Sales Price").default("0"),
  reorderLevel: nonNegativeDecimalString("Reorder Level").default("0"),
  weightKg: nonNegativeDecimalString("Weight (kg)").default("0"),
  volumeCbm: nonNegativeDecimalString("Volume (cbm)").default("0"),
  trackInventory: z.boolean().default(true),
  trackBatches: z.boolean().default(false),
  trackExpiry: z.boolean().default(false),
});

const numericString = (fieldName: string, opts?: { minZero?: boolean; positive?: boolean }) =>
  z
    .union([z.string(), z.number()])
    .transform((v) => String(v).trim())
    .refine(
      (v) => {
        if (!/^-?\d+(\.\d+)?$/.test(v)) return false;
        const n = Number(v);
        if (opts?.positive) return n > 0;
        if (opts?.minZero) return n >= 0;
        return true;
      },
      {
        message: opts?.positive
          ? `${fieldName} must be greater than 0`
          : `${fieldName} must be a valid non-negative number`,
      }
    );

export const journalEntrySchema = z.object({
  entryNumber: z
    .string()
    .trim()
    .min(2, "Entry Number is required (at least 2 characters)")
    .max(64),
  entryDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Entry Date must be in YYYY-MM-DD format"),
  entryType: z.enum([
    "standard",
    "opening",
    "contra",
    "adjustment",
    "reversal",
    "closing",
  ]),
  narration: z
    .string()
    .trim()
    .min(3, "Narration is required (at least 3 characters, e.g. 'Opening Capital')")
    .max(500),
  lines: z
    .array(
      z.object({
        accountId: z.string().uuid("Select a valid ledger account on every line"),
        partyId: z.string().uuid().optional().nullable(),
        description: z.string().trim().max(240).optional().default(""),
        debitBase: numericString("Debit", { minZero: true }),
        creditBase: numericString("Credit", { minZero: true }),
      })
    )
    .min(2, "At least two journal lines (debit and credit) are required"),
});

export const invoiceItemSchema = z.object({
  productId: z.string().uuid().optional().nullable(),
  warehouseId: z.string().uuid().optional().nullable(),
  description: z.string().trim().min(1, "Item description is required"),
  hsnSacCode: z.string().trim().optional().default(""),
  quantity: numericString("Quantity", { positive: true }),
  unitCode: z.string().trim().default("KG"),
  rateFc: numericString("Rate", { minZero: true }),
  discountFc: numericString("Discount", { minZero: true }).default("0"),
  gstRatePercent: numericString("GST %", { minZero: true }).default("0"),
});

export const salesInvoiceSchema = z.object({
  invoiceNumber: z.string().trim().min(2, "Invoice # is required").max(64),
  documentType: z.enum(["invoice", "export_invoice", "credit_note", "sales_return"]).default("invoice"),
  invoiceDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Valid Invoice Date is required"),
  dueDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().or(z.literal("")),
  partyId: z.string().uuid("Select a valid customer"),
  placeOfSupplyState: z.string().trim().max(2).default("27"),
  isExport: z.boolean().default(false),
  exportType: z.enum(["lut_zero_rated", "with_igst"]).optional(),
  currencyCode: z.string().length(3).default("INR"),
  exchangeRate: numericString("FX Rate", { positive: true }).default("1"),
  notes: z.string().max(1000).optional().default(""),
  items: z.array(invoiceItemSchema).min(1, "At least one invoice line item is required"),
});

export const expenseSchema = z.object({
  expenseNumber: z.string().trim().min(2, "Expense # is required").max(64),
  expenseDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Valid Expense Date is required"),
  partyId: z.string().uuid().optional().or(z.literal("")),
  expenseAccountId: z.string().uuid("Select an Expense Ledger Account"),
  paymentAccountId: z.string().uuid().optional().or(z.literal("")),
  category: z.string().trim().min(2).max(80),
  paymentStatus: z.enum(["paid", "unpaid"]).default("paid"),
  amountFc: numericString("Amount", { positive: true }),
  gstRatePercent: numericString("GST %", { minZero: true }).default("0"),
  notes: z.string().max(500).optional().default(""),
});
