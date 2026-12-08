import { describe, expect, it } from "vitest";
import { partySchema, salesInvoiceSchema } from "@/lib/validators/schemas";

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
