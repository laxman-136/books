import { describe, expect, it } from "vitest";
import { companySettingsSchema, partySchema, productSchema, salesInvoiceSchema } from "@/lib/validators/schemas";

describe("Zod Validation Schemas", () => {
  it("validates party GSTIN and required fields", () => {
    const valid = partySchema.safeParse({
      code: "CUST-001",
      partyType: "customer",
      name: "Malabar Spice Traders",
      gstin: "32AAACM1234F1Z2",
      stateCode: "32",
      country: "India",
      currencyCode: "INR",
    });
    expect(valid.success).toBe(true);

    const badGstin = partySchema.safeParse({
      code: "CUST-002",
      partyType: "customer",
      name: "Bad GSTIN Party",
      gstin: "12345",
    });
    expect(badGstin.success).toBe(false);
  });

  it("rejects invalid placeholder values in company statutory settings", () => {
    const invalid = companySettingsSchema.safeParse({
      companyName: "NAGATERRA",
      gstin: "TEST",
      pan: "TEST",
      iecCode: "TEST",
      stateCode: "27",
      bankAccountNumber: "test",
      bankIfsc: "test",
    });
    expect(invalid.success).toBe(false);

    const valid = companySettingsSchema.safeParse({
      companyName: "NAGATERRA",
      tradeName: "NAGATERRA GLOBAL TRADE",
      gstin: "27AAACN1234F1Z5",
      pan: "AAACN1234F",
      iecCode: "AAACN1234F",
      stateCode: "27",
      postalCode: "400001",
      email: "accounts@nagaterraglobaltrade.com",
      phone: "+91 98200 12345",
      bankName: "HDFC Bank",
      bankAccountNumber: "50200012345678",
      bankIfsc: "HDFC0001234",
      bankSwift: "HDFCINBB",
    });
    expect(valid.success).toBe(true);
  });

  it("enforces numeric 4-8 digit HSN/SAC and non-negative prices on products", () => {
    const badHsn = productSchema.safeParse({
      sku: "SPICE-01",
      name: "Cardamom",
      unitId: "550e8400-e29b-41d4-a716-446655440000",
      hsnSacCode: "ABC12",
    });
    expect(badHsn.success).toBe(false);

    const negPrice = productSchema.safeParse({
      sku: "SPICE-01",
      name: "Cardamom",
      unitId: "550e8400-e29b-41d4-a716-446655440000",
      purchasePrice: "-50",
    });
    expect(negPrice.success).toBe(false);
  });

  it("requires at least one line item on sales invoices", () => {
    const invalid = salesInvoiceSchema.safeParse({
      invoiceNumber: "NG-INV-001",
      invoiceDate: "2026-04-10",
      partyId: "550e8400-e29b-41d4-a716-446655440000",
      items: [],
    });
    expect(invalid.success).toBe(false);
  });
});
