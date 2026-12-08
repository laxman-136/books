import Decimal from "decimal.js";
import { D, roundMoney, roundRate, sumDecimals } from "@/lib/utils/decimal";

export type AllocationMethod = "quantity" | "value" | "weight" | "volume" | "manual";

export interface LandedCostLineInput {
  purchaseBillItemId: string;
  productId: string;
  warehouseId: string;
  quantity: string;
  goodsValueBase: string;
  weightKg?: string;
  volumeCbm?: string;
  manualWeight?: string;
}

export interface LandedCostAllocationOutput {
  purchaseBillItemId: string;
  productId: string;
  warehouseId: string;
  basisValue: string;
  allocationRatio: string;
  allocatedCostBase: string;
  newTotalItemCostBase: string;
  newUnitCostBase: string;
}

/**
 * Allocates total landed costs across import bill lines without losing or inventing paise.
 * Any rounding remainder is absorbed by the line with the largest allocation basis.
 */
export function allocateLandedCosts(
  items: LandedCostLineInput[],
  totalLandedCostBase: string,
  method: AllocationMethod
): LandedCostAllocationOutput[] {
  if (items.length === 0) {
    throw new Error("At least one purchase bill item is required for landed cost allocation.");
  }

  const totalCost = roundMoney(D(totalLandedCostBase), 2);
  if (totalCost.lt(0)) {
    throw new Error("Total landed cost cannot be negative.");
  }

  const basisValues = items.map((item) => {
    switch (method) {
      case "quantity":
        return D(item.quantity);
      case "value":
        return D(item.goodsValueBase);
      case "weight":
        return D(item.weightKg ?? "0").times(D(item.quantity));
      case "volume":
        return D(item.volumeCbm ?? "0").times(D(item.quantity));
      case "manual":
        return D(item.manualWeight ?? "0");
    }
  });

  const basisSum = sumDecimals(basisValues);
  if (basisSum.lte(0)) {
    throw new Error(
      `Total allocation basis for method "${method}" is zero. Provide non-zero ${method} values.`
    );
  }

  let runningAllocated = new Decimal(0);
  let maxIndex = 0;
  let maxBasis = new Decimal(-1);

  const rawAllocations = items.map((item, idx) => {
    const basis = basisValues[idx]!;
    if (basis.gt(maxBasis)) {
      maxBasis = basis;
      maxIndex = idx;
    }
    const ratio = basis.div(basisSum);
    const allocated = roundMoney(totalCost.times(ratio), 2);
    runningAllocated = runningAllocated.plus(allocated);
    return { item, basis, ratio, allocated };
  });

  // Reconcile rounding remainder on the largest basis line
  const remainder = totalCost.minus(runningAllocated);
  if (!remainder.eq(0) && rawAllocations[maxIndex]) {
    rawAllocations[maxIndex]!.allocated = rawAllocations[maxIndex]!.allocated.plus(remainder);
  }

  return rawAllocations.map(({ item, basis, ratio, allocated }) => {
    const newTotal = roundMoney(D(item.goodsValueBase).plus(allocated), 2);
    const qty = D(item.quantity);
    const unitCost = qty.gt(0) ? roundRate(newTotal.div(qty), 6) : new Decimal(0);

    return {
      purchaseBillItemId: item.purchaseBillItemId,
      productId: item.productId,
      warehouseId: item.warehouseId,
      basisValue: basis.toDecimalPlaces(4).toFixed(4),
      allocationRatio: ratio.toDecimalPlaces(8).toFixed(8),
      allocatedCostBase: allocated.toFixed(2),
      newTotalItemCostBase: newTotal.toFixed(2),
      newUnitCostBase: unitCost.toFixed(6),
    };
  });
}

export interface ExportShipmentProfitability {
  exportRevenueBase: string;
  cogsBase: string;
  freightBase: string;
  insuranceBase: string;
  otherExportCostsBase: string;
  realisedFxGainLossBase: string;
  grossProfitBase: string;
  netShipmentProfitBase: string;
  marginPercent: string;
}

export function computeExportShipmentProfitability(params: {
  exportValueBase: string;
  cogsBase: string;
  freightBase: string;
  insuranceBase: string;
  otherExportCostsBase: string;
  realisedFxGainLossBase?: string;
}): ExportShipmentProfitability {
  const rev = D(params.exportValueBase);
  const cogs = D(params.cogsBase);
  const freight = D(params.freightBase);
  const ins = D(params.insuranceBase);
  const other = D(params.otherExportCostsBase);
  const fx = D(params.realisedFxGainLossBase ?? "0");

  const grossProfit = rev.minus(cogs);
  const netProfit = grossProfit.minus(freight).minus(ins).minus(other).plus(fx);
  const margin = rev.gt(0) ? netProfit.div(rev).times(100) : new Decimal(0);

  return {
    exportRevenueBase: roundMoney(rev, 2).toFixed(2),
    cogsBase: roundMoney(cogs, 2).toFixed(2),
    freightBase: roundMoney(freight, 2).toFixed(2),
    insuranceBase: roundMoney(ins, 2).toFixed(2),
    otherExportCostsBase: roundMoney(other, 2).toFixed(2),
    realisedFxGainLossBase: roundMoney(fx, 2).toFixed(2),
    grossProfitBase: roundMoney(grossProfit, 2).toFixed(2),
    netShipmentProfitBase: roundMoney(netProfit, 2).toFixed(2),
    marginPercent: roundMoney(margin, 2).toFixed(2),
  };
}
