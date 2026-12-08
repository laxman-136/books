import Decimal from "decimal.js";
import { D, roundMoney, roundRate } from "@/lib/utils/decimal";

export type StockMovementType =
  | "opening"
  | "purchase_in"
  | "sale_out"
  | "adjustment_in"
  | "adjustment_out"
  | "transfer_in"
  | "transfer_out"
  | "return_in"
  | "return_out"
  | "landed_cost_adj";

export interface StockMovementRecord {
  movementDate: string;
  productId: string;
  warehouseId: string;
  movementType: StockMovementType;
  quantityDelta: string;
  unitCost: string;
  totalCost: string;
  batchNumber?: string | null;
  expiryDate?: string | null;
}

export interface StockValuationState {
  productId: string;
  warehouseId: string;
  quantityOnHand: string;
  totalValue: string;
  weightedAvgCost: string;
  lastMovementDate: string | null;
}

/**
 * Replays stock movements chronologically to derive Weighted Average Cost (WAC)
 * and enforces the negative stock guard unless explicitly overridden.
 */
export function computeWeightedAverageValuation(
  movements: StockMovementRecord[],
  options: { allowNegativeStock?: boolean } = {}
): StockValuationState[] {
  const sorted = [...movements].sort((a, b) => a.movementDate.localeCompare(b.movementDate));
  const stateMap = new Map<
    string,
    {
      productId: string;
      warehouseId: string;
      qty: Decimal;
      val: Decimal;
      lastDate: string | null;
    }
  >();

  for (const m of sorted) {
    const key = `${m.productId}::${m.warehouseId}`;
    const current = stateMap.get(key) ?? {
      productId: m.productId,
      warehouseId: m.warehouseId,
      qty: new Decimal(0),
      val: new Decimal(0),
      lastDate: null,
    };

    const delta = D(m.quantityDelta);

    if (m.movementType === "landed_cost_adj") {
      // Landed cost increases valuation without changing quantity
      current.val = current.val.plus(D(m.totalCost));
    } else if (delta.gt(0)) {
      current.qty = current.qty.plus(delta);
      current.val = current.val.plus(D(m.totalCost));
    } else if (delta.lt(0)) {
      const nextQty = current.qty.plus(delta);
      if (!options.allowNegativeStock && nextQty.lt(0)) {
        throw new Error(
          `Negative stock prevented for product ${m.productId} in warehouse ${m.warehouseId}: available ${current.qty.toFixed(4)}, requested ${delta.abs().toFixed(4)}`
        );
      }
      const currentWac = current.qty.gt(0) ? current.val.div(current.qty) : D(m.unitCost);
      const outValue =
        nextQty.eq(0)
          ? current.val // Deplete exact remaining value to avoid penny residue
          : roundMoney(delta.abs().times(currentWac), 2);
      current.qty = nextQty;
      current.val = current.val.minus(outValue);
    }

    current.lastDate = m.movementDate;
    stateMap.set(key, current);
  }

  return Array.from(stateMap.values()).map((s) => ({
    productId: s.productId,
    warehouseId: s.warehouseId,
    quantityOnHand: s.qty.toDecimalPlaces(4).toFixed(4),
    totalValue: roundMoney(s.val, 2).toFixed(2),
    weightedAvgCost: s.qty.gt(0)
      ? roundRate(s.val.div(s.qty), 6).toFixed(6)
      : "0.000000",
    lastMovementDate: s.lastDate,
  }));
}

/**
 * Computes the outgoing COGS value for a proposed sale/issue under Weighted Average Cost.
 */
export function quoteOutgoingWacCost(params: {
  availableQty: string;
  availableValue: string;
  issueQty: string;
  allowNegativeStock?: boolean;
}): { unitCost: string; totalCost: string } {
  const availQty = D(params.availableQty);
  const availVal = D(params.availableValue);
  const issueQty = D(params.issueQty);

  if (issueQty.lte(0)) {
    throw new Error("Issue quantity must be positive.");
  }
  if (!params.allowNegativeStock && availQty.lt(issueQty)) {
    throw new Error(
      `Insufficient stock: available ${availQty.toFixed(4)}, requested ${issueQty.toFixed(4)}.`
    );
  }
  if (availQty.lte(0)) {
    return { unitCost: "0.000000", totalCost: "0.00" };
  }

  const wac = availVal.div(availQty);
  const totalCost = availQty.eq(issueQty) ? availVal : roundMoney(issueQty.times(wac), 2);

  return {
    unitCost: roundRate(wac, 6).toFixed(6),
    totalCost: roundMoney(totalCost, 2).toFixed(2),
  };
}
