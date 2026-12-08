import { describe, expect, it } from "vitest";
import { buildGstr3bSummary, computeGstLine, validateGstin } from "@/lib/gst/engine";

describe("Indian GST Engine", () => {
  it("validates Indian GSTIN format and state code", () => {
    expect(validateGstin("27AAACN1234F1Z5")).toEqual({ valid: true, stateCode: "27" });
    expect(validateGstin("99AAACN1234F1Z5").valid).toBe(false);
    expect(validateGstin("INVALID").valid).toBe(false);
  });

  it("splits intra-state supplies into CGST + SGST and inter-state into IGST", () => {
    const intra = computeGstLine(
      { description: "Black Pepper", quantity: "100", rateFc: "500", gstRatePercent: "5" },
      { companyStateCode: "27", placeOfSupplyStateCode: "27" }
    );
    expect(intra.supplyType).toBe("intra_state");
    expect(intra.taxableBase).toBe("50000.00");
    expect(intra.cgstBase).toBe("1250.00");
    expect(intra.sgstBase).toBe("1250.00");
    expect(intra.igstBase).toBe("0.00");
    expect(intra.lineTotalBase).toBe("52500.00");

    const inter = computeGstLine(
      { description: "Black Pepper", quantity: "100", rateFc: "500", gstRatePercent: "5" },
      { companyStateCode: "27", placeOfSupplyStateCode: "07" }
    );
    expect(inter.supplyType).toBe("inter_state");
    expect(inter.cgstBase).toBe("0.00");
    expect(inter.igstBase).toBe("2500.00");
    expect(inter.lineTotalBase).toBe("52500.00");
  });

  it("treats LUT exports as zero-rated supplies", () => {
    const exp = computeGstLine(
      {
        description: "Cardamom Grade A",
        quantity: "1000",
        rateFc: "22",
        gstRatePercent: "5",
        isExport: true,
        exportType: "lut_zero_rated",
      },
      { companyStateCode: "27", placeOfSupplyStateCode: "97", exchangeRate: "85.00" }
    );
    expect(exp.supplyType).toBe("export_zero_rated");
    expect(exp.taxableBase).toBe("1870000.00");
    expect(exp.totalTaxBase).toBe("0.00");
  });

  it("computes GSTR-3B net GST payable applying IGST ITC cross-utilization", () => {
    const summary = buildGstr3bSummary([
      {
        supplyDirection: "output",
        supplyCategory: "b2b",
        taxRatePercent: "18",
        taxableValueBase: "100000.00",
        cgstBase: "9000.00",
        sgstBase: "9000.00",
        igstBase: "0.00",
        utgstBase: "0.00",
        cessBase: "0.00",
        isReverseCharge: false,
        isItcEligible: true,
      },
      {
        supplyDirection: "input",
        supplyCategory: "b2b",
        taxRatePercent: "18",
        taxableValueBase: "60000.00",
        cgstBase: "0.00",
        sgstBase: "0.00",
        igstBase: "10800.00",
        utgstBase: "0.00",
        cessBase: "0.00",
        isReverseCharge: false,
        isItcEligible: true,
      },
    ]);

    // Total output = 9000 CGST + 9000 SGST = 18000; Input IGST 10800 offsets 9000 CGST + 1800 SGST
    expect(summary.netCashPayableCgst).toBe("0.00");
    expect(summary.netCashPayableSgst).toBe("7200.00");
    expect(summary.totalNetGstPayable).toBe("7200.00");
  });
});
