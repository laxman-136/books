import { describe, expect, it } from "vitest";
import { computeWeightedAverageValuation, quoteOutgoingWacCost } from "@/lib/inventory/engine";

describe("Inventory Weighted Average Costing Engine", () => {
  it("tracks weighted average cost across purchases, landed costs, and sales without penny drift", () => {
    const state = computeWeightedAverageValuation([
      {
        movementDate: "2026-04-01",
        productId: "cloves",
        warehouseId: "wh1",
        movementType: "purchase_in",
        quantityDelta: "100",
        unitCost: "500.000000",
        totalCost: "50000.00",
      },
      {
        movementDate: "2026-04-03",
        productId: "cloves",
        warehouseId: "wh1",
        movementType: "purchase_in",
        quantityDelta: "100",
        unitCost: "600.000000",
        totalCost: "60000.00",
      },
      // Landed cost allocation adds ₹10,000 -> total 120,000 for 200 kg => WAC 600/kg
      {
        movementDate: "2026-04-04",
        productId: "cloves",
        warehouseId: "wh1",
        movementType: "landed_cost_adj",
        quantityDelta: "0",
        unitCost: "0.000000",
        totalCost: "10000.00",
      },
      // Sell 50 kg => COGS 50 * 600 = 30,000; remaining 150 kg valued at 90,000
      {
        movementDate: "2026-04-05",
        productId: "cloves",
        warehouseId: "wh1",
        movementType: "sale_out",
        quantityDelta: "-50",
        unitCost: "600.000000",
        totalCost: "-30000.00",
      },
    ]);

    expect(state).toHaveLength(1);
    expect(state[0]!.quantityOnHand).toBe("150.0000");
    expect(state[0]!.totalValue).toBe("90000.00");
    expect(state[0]!.weightedAvgCost).toBe("600.000000");
  });

  it("blocks negative stock by default and allows explicit override", () => {
    expect(() =>
      quoteOutgoingWacCost({
        availableQty: "10",
        availableValue: "5000",
        issueQty: "12",
        allowNegativeStock: false,
      })
    ).toThrow(/Insufficient stock/);

    const overridden = quoteOutgoingWacCost({
      availableQty: "10",
      availableValue: "5000",
      issueQty: "12",
      allowNegativeStock: true,
    });
    expect(overridden.unitCost).toBe("500.000000");
  });
});
