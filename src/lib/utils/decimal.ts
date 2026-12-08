import Decimal from "decimal.js";

// Configure Decimal.js globally for financial precision
Decimal.set({
  precision: 28,
  rounding: Decimal.ROUND_HALF_UP,
});

export type DecimalInput = Decimal | string | number;

/**
 * Safely converts string/number/Decimal to a Decimal instance.
 * Prefer passing string representations from PostgreSQL NUMERIC columns.
 */
export function D(value: DecimalInput | null | undefined): Decimal {
  if (value === null || value === undefined || value === "") {
    return new Decimal(0);
  }
  return new Decimal(value);
}

/**
 * Rounds a monetary amount to 2 decimal places (or specified scale) using HALF_UP.
 */
export function roundMoney(value: DecimalInput, decimals = 2): Decimal {
  return D(value).toDecimalPlaces(decimals, Decimal.ROUND_HALF_UP);
}

/**
 * Rounds an exchange rate or unit cost to 6 decimal places using HALF_UP.
 */
export function roundRate(value: DecimalInput, decimals = 6): Decimal {
  return D(value).toDecimalPlaces(decimals, Decimal.ROUND_HALF_UP);
}

/**
 * Sums an array of Decimal-compatible values without floating-point drift.
 */
export function sumDecimals(values: DecimalInput[]): Decimal {
  return values.reduce<Decimal>((acc, v) => acc.plus(D(v)), new Decimal(0));
}

export function isZero(value: DecimalInput, tolerance = "0.0001"): boolean {
  return D(value).abs().lte(new Decimal(tolerance));
}

export function equalsMoney(a: DecimalInput, b: DecimalInput, decimals = 2): boolean {
  return roundMoney(a, decimals).equals(roundMoney(b, decimals));
}

export function toDbString(value: DecimalInput, decimals = 4): string {
  return D(value).toDecimalPlaces(decimals, Decimal.ROUND_HALF_UP).toFixed(decimals);
}

/**
 * Formats a number in the Indian numbering system (12,34,567.89) or international format.
 */
export function formatCurrency(
  value: DecimalInput,
  currencyCode = "INR",
  decimals = 2
): string {
  const num = Number(roundMoney(value, decimals).toFixed(decimals));
  const locale = currencyCode === "INR" ? "en-IN" : "en-US";
  try {
    return new Intl.NumberFormat(locale, {
      style: "currency",
      currency: currencyCode,
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals,
    }).format(num);
  } catch {
    return `${currencyCode} ${num.toFixed(decimals)}`;
  }
}

export function formatNumber(value: DecimalInput, decimals = 2, indian = true): string {
  const num = Number(roundMoney(value, decimals).toFixed(decimals));
  return new Intl.NumberFormat(indian ? "en-IN" : "en-US", {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(num);
}
