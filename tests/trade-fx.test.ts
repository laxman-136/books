import { describe, expect, it } from "vitest";
import { allocateLandedCosts, computeExportShipmentProfitability } from "@/lib/trade/engine";

describe("Import Landed Cost & Export Profitability Engine", () => {
  it("allocates landed costs across import items with exact sum reconciliation", () => {
    const allocations = allocateLandedCosts(
      [
        {
          purchaseBillItemId: "item-1",
          productId: "p1",
          warehouseId: "w1",
          quantity: "300",
          goodsValueBase: "100000.00",
          weightKg: "1",
        },
        {
          purchaseBillItemId: "item-2",
          productId: "p2",
          warehouseId: "w1",
          quantity: "200",
          goodsValueBase: "200000.00",
          weightKg: "2",
        },
        {
          purchaseBillItemId: "item-3",
          productId: "p3",
          warehouseId: "w1",
          quantity: "100",
          goodsValueBase: "150000.00",
          weightKg: "1.5",
        },
      ],
      "45000.01", // Deliberately non-divisible amount to test rounding remainder
      "value"
    );

    const sum = allocations.reduce((acc, a) => acc + Number(a.allocatedCostBase), 0);
    expect(sum.toFixed(2)).toBe("45000.01");
    expect(allocations[1]!.newTotalItemCostBase).toBe("220000.01");
  });

  it("calculates export shipment profitability accurately", () => {
    const prof = computeExportShipmentProfitability({
      exportValueBase: "1700000.00",
      cogsBase: "1100000.00",
      freightBase: "95000.00",
      insuranceBase: "12000.00",
      otherExportCostsBase: "18000.00",
      realisedFxGainLossBase: "15000.00",
    });

    expect(prof.grossProfitBase).toBe("600000.00");
    expect(prof.netShipmentProfitBase).toBe("490000.00");
    expect(prof.marginPercent).toBe("28.82");
  });
});
