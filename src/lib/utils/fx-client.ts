export interface FxQuoteResponse {
  rate: string;
  source: string;
  effectiveDate: string;
  error?: string;
}

export async function fetchFxRateToInr(
  fromCurrency: string,
  date?: string,
  forceLive = false
): Promise<FxQuoteResponse> {
  const code = fromCurrency.trim().toUpperCase();
  if (code === "INR") {
    return { rate: "1.000000", source: "base_parity", effectiveDate: date ?? "" };
  }
  const params = new URLSearchParams({ from: code, to: "INR" });
  if (date) params.set("date", date);
  if (forceLive) params.set("live", "1");

  const res = await fetch(`/api/fx/rate?${params.toString()}`);
  const data = (await res.json()) as FxQuoteResponse;
  if (!res.ok || !data.rate) {
    return {
      rate: "",
      source: "error",
      effectiveDate: date ?? "",
      error: data.error || `Could not fetch FX rate for ${code} → INR`,
    };
  }
  return data;
}
