import Decimal from "decimal.js";
import { D, roundMoney } from "@/lib/utils/decimal";
import { INDIAN_STATES } from "@/lib/constants/india";

export interface GstLineInput {
  hsnSacCode?: string;
  description: string;
  quantity: string;
  rateFc: string;
  discountFc?: string;
  gstRatePercent: string;
  cessPercent?: string;
  isExempt?: boolean;
  isExport?: boolean;
  exportType?: "lut_zero_rated" | "with_igst";
}

export interface GstContextInput {
  companyStateCode: string;
  placeOfSupplyStateCode: string;
  exchangeRate?: string;
  isReverseCharge?: boolean;
}

export interface GstLineBreakdown {
  taxableFc: string;
  taxableBase: string;
  supplyType: "intra_state" | "inter_state" | "utgst" | "export_zero_rated" | "export_igst" | "exempt";
  cgstBase: string;
  sgstBase: string;
  utgstBase: string;
  igstBase: string;
  cessBase: string;
  totalTaxBase: string;
  lineTotalFc: string;
  lineTotalBase: string;
}

const GSTIN_REGEX = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/;

export function validateGstin(gstin: string): { valid: boolean; stateCode?: string; error?: string } {
  const normalized = gstin.trim().toUpperCase();
  if (!GSTIN_REGEX.test(normalized)) {
    return { valid: false, error: "GSTIN must be a valid 15-character alphanumeric Indian GSTIN." };
  }
  const stateCode = normalized.slice(0, 2);
  const stateExists = INDIAN_STATES.some((s) => s.code === stateCode);
  if (!stateExists) {
    return { valid: false, error: `Unknown GST state code "${stateCode}" in GSTIN.` };
  }
  return { valid: true, stateCode };
}

/**
 * Computes Indian GST breakdown for a single invoice or bill line using exact Decimal arithmetic.
 */
export function computeGstLine(line: GstLineInput, ctx: GstContextInput): GstLineBreakdown {
  const exRate = D(ctx.exchangeRate ?? "1");
  const grossFc = D(line.quantity).times(D(line.rateFc));
  const taxableFc = roundMoney(grossFc.minus(D(line.discountFc ?? "0")), 4);
  const taxableBase = roundMoney(taxableFc.times(exRate), 2);
  const rate = D(line.gstRatePercent);
  const cessRate = D(line.cessPercent ?? "0");

  let cgst = new Decimal(0);
  let sgst = new Decimal(0);
  let utgst = new Decimal(0);
  let igst = new Decimal(0);
  let cess = new Decimal(0);
  let supplyType: GstLineBreakdown["supplyType"];

  if (line.isExempt || rate.eq(0)) {
    supplyType = line.isExport ? "export_zero_rated" : "exempt";
  } else if (line.isExport) {
    if (line.exportType === "with_igst") {
      supplyType = "export_igst";
      igst = roundMoney(taxableBase.times(rate).div(100), 2);
    } else {
      supplyType = "export_zero_rated";
    }
  } else if (ctx.companyStateCode === ctx.placeOfSupplyStateCode) {
    const posState = INDIAN_STATES.find((s) => s.code === ctx.placeOfSupplyStateCode);
    const halfRate = rate.div(2);
    cgst = roundMoney(taxableBase.times(halfRate).div(100), 2);
    if (posState?.isUnionTerritoryWithoutLegislature) {
      supplyType = "utgst";
      utgst = roundMoney(taxableBase.times(halfRate).div(100), 2);
    } else {
      supplyType = "intra_state";
      sgst = roundMoney(taxableBase.times(halfRate).div(100), 2);
    }
    cess = roundMoney(taxableBase.times(cessRate).div(100), 2);
  } else {
    supplyType = "inter_state";
    igst = roundMoney(taxableBase.times(rate).div(100), 2);
    cess = roundMoney(taxableBase.times(cessRate).div(100), 2);
  }

  const totalTaxBase = cgst.plus(sgst).plus(utgst).plus(igst).plus(cess);
  const totalTaxFc = exRate.eq(1) ? totalTaxBase : roundMoney(totalTaxBase.div(exRate), 2);

  return {
    taxableFc: roundMoney(taxableFc, 2).toFixed(2),
    taxableBase: taxableBase.toFixed(2),
    supplyType,
    cgstBase: cgst.toFixed(2),
    sgstBase: sgst.toFixed(2),
    utgstBase: utgst.toFixed(2),
    igstBase: igst.toFixed(2),
    cessBase: cess.toFixed(2),
    totalTaxBase: totalTaxBase.toFixed(2),
    lineTotalFc: roundMoney(taxableFc.plus(totalTaxFc), 2).toFixed(2),
    lineTotalBase: roundMoney(taxableBase.plus(totalTaxBase), 2).toFixed(2),
  };
}

export interface TaxTransactionRecord {
  supplyDirection: "output" | "input";
  supplyCategory:
    | "b2b"
    | "b2c"
    | "export_lut"
    | "export_igst"
    | "import_goods"
    | "import_services"
    | "rcm"
    | "exempt"
    | "nil_rated";
  hsnSacCode?: string;
  taxRatePercent: string;
  taxableValueBase: string;
  cgstBase: string;
  sgstBase: string;
  igstBase: string;
  utgstBase: string;
  cessBase: string;
  isReverseCharge: boolean;
  isItcEligible: boolean;
}

export interface Gstr3bSummary {
  outwardTaxableSupplies: string;
  outwardZeroRatedExports: string;
  outwardExemptSupplies: string;
  outputCgst: string;
  outputSgst: string;
  outputIgst: string;
  rcmPayableCgst: string;
  rcmPayableSgst: string;
  rcmPayableIgst: string;
  eligibleItcCgst: string;
  eligibleItcSgst: string;
  eligibleItcIgst: string;
  netCashPayableCgst: string;
  netCashPayableSgst: string;
  netCashPayableIgst: string;
  totalNetGstPayable: string;
}

export function buildGstr3bSummary(txns: TaxTransactionRecord[]): Gstr3bSummary {
  let outwardTaxable = new Decimal(0);
  let zeroRatedExports = new Decimal(0);
  let exemptSupplies = new Decimal(0);

  let outCgst = new Decimal(0);
  let outSgst = new Decimal(0);
  let outIgst = new Decimal(0);

  let rcmCgst = new Decimal(0);
  let rcmSgst = new Decimal(0);
  let rcmIgst = new Decimal(0);

  let itcCgst = new Decimal(0);
  let itcSgst = new Decimal(0);
  let itcIgst = new Decimal(0);

  for (const t of txns) {
    const taxable = D(t.taxableValueBase);
    const c = D(t.cgstBase);
    const s = D(t.sgstBase).plus(D(t.utgstBase));
    const i = D(t.igstBase);

    if (t.supplyDirection === "output") {
      if (t.supplyCategory === "export_lut" || t.supplyCategory === "export_igst") {
        zeroRatedExports = zeroRatedExports.plus(taxable);
      } else if (t.supplyCategory === "exempt" || t.supplyCategory === "nil_rated") {
        exemptSupplies = exemptSupplies.plus(taxable);
      } else {
        outwardTaxable = outwardTaxable.plus(taxable);
      }
      outCgst = outCgst.plus(c);
      outSgst = outSgst.plus(s);
      outIgst = outIgst.plus(i);
    } else {
      if (t.isReverseCharge) {
        rcmCgst = rcmCgst.plus(c);
        rcmSgst = rcmSgst.plus(s);
        rcmIgst = rcmIgst.plus(i);
      }
      if (t.isItcEligible) {
        itcCgst = itcCgst.plus(c);
        itcSgst = itcSgst.plus(s);
        itcIgst = itcIgst.plus(i);
      }
    }
  }

  // Indian GST ITC Utilization Rule: IGST ITC is utilized first against IGST, then CGST/SGST.
  const totalOutIgst = outIgst.plus(rcmIgst);
  const totalOutCgst = outCgst.plus(rcmCgst);
  const totalOutSgst = outSgst.plus(rcmSgst);

  let remItcIgst = itcIgst;
  const igstUsedOnIgst = Decimal.min(totalOutIgst, remItcIgst);
  let netIgst = totalOutIgst.minus(igstUsedOnIgst);
  remItcIgst = remItcIgst.minus(igstUsedOnIgst);

  const igstUsedOnCgst = Decimal.min(totalOutCgst, remItcIgst);
  remItcIgst = remItcIgst.minus(igstUsedOnCgst);
  const netCgstAfterIgst = totalOutCgst.minus(igstUsedOnCgst);

  const igstUsedOnSgst = Decimal.min(totalOutSgst, remItcIgst);
  const netSgstAfterIgst = totalOutSgst.minus(igstUsedOnSgst);

  const cgstUsedOnCgst = Decimal.min(netCgstAfterIgst, itcCgst);
  const netCgst = netCgstAfterIgst.minus(cgstUsedOnCgst);
  const remItcCgst = itcCgst.minus(cgstUsedOnCgst);

  const sgstUsedOnSgst = Decimal.min(netSgstAfterIgst, itcSgst);
  const netSgst = netSgstAfterIgst.minus(sgstUsedOnSgst);
  const remItcSgst = itcSgst.minus(sgstUsedOnSgst);

  // Remaining CGST/SGST ITC can offset remaining IGST liability
  const cgstUsedOnIgst = Decimal.min(netIgst, remItcCgst);
  netIgst = netIgst.minus(cgstUsedOnIgst);
  const sgstUsedOnIgst = Decimal.min(netIgst, remItcSgst);
  netIgst = netIgst.minus(sgstUsedOnIgst);

  const totalPayable = netCgst.plus(netSgst).plus(netIgst);

  return {
    outwardTaxableSupplies: roundMoney(outwardTaxable, 2).toFixed(2),
    outwardZeroRatedExports: roundMoney(zeroRatedExports, 2).toFixed(2),
    outwardExemptSupplies: roundMoney(exemptSupplies, 2).toFixed(2),
    outputCgst: roundMoney(outCgst, 2).toFixed(2),
    outputSgst: roundMoney(outSgst, 2).toFixed(2),
    outputIgst: roundMoney(outIgst, 2).toFixed(2),
    rcmPayableCgst: roundMoney(rcmCgst, 2).toFixed(2),
    rcmPayableSgst: roundMoney(rcmSgst, 2).toFixed(2),
    rcmPayableIgst: roundMoney(rcmIgst, 2).toFixed(2),
    eligibleItcCgst: roundMoney(itcCgst, 2).toFixed(2),
    eligibleItcSgst: roundMoney(itcSgst, 2).toFixed(2),
    eligibleItcIgst: roundMoney(itcIgst, 2).toFixed(2),
    netCashPayableCgst: roundMoney(netCgst, 2).toFixed(2),
    netCashPayableSgst: roundMoney(netSgst, 2).toFixed(2),
    netCashPayableIgst: roundMoney(netIgst, 2).toFixed(2),
    totalNetGstPayable: roundMoney(totalPayable, 2).toFixed(2),
  };
}
