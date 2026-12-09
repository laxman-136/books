export interface FxQuoteResponse {
  rate: string;
  source: string;
  effectiveDate: string;
  error?: string;
}

const CLIENT_FX_TTL_MS = 5 * 60 * 1000;
const clientFxCache = new Map<string, { value: FxQuoteResponse; expiresAt: number }>();
const inFlightFx = new Map<string, Promise<FxQuoteResponse>>();

export async function fetchFxRateToInr(
  fromCurrency: string,
  date?: string,
  forceLive = false
): Promise<FxQuoteResponse> {
  const code = fromCurrency.trim().toUpperCase();
  if (code === "INR") {
    return { rate: "1.000000", source: "base_parity", effectiveDate: date ?? "" };
  }

  const cacheKey = `${code}:INR:${date ?? "latest"}`;
  if (!forceLive) {
    const cached = clientFxCache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) {
      return cached.value;
    }
    const existing = inFlightFx.get(cacheKey);
    if (existing) return existing;
  }

  const params = new URLSearchParams({ from: code, to: "INR" });
  if (date) params.set("date", date);
  if (forceLive) params.set("live", "1");

  const reqPromise = (async (): Promise<FxQuoteResponse> => {
    try {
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
      clientFxCache.set(cacheKey, {
        value: data,
        expiresAt: Date.now() + CLIENT_FX_TTL_MS,
      });
      return data;
    } catch (err) {
      return {
        rate: "",
        source: "error",
        effectiveDate: date ?? "",
        error: err instanceof Error ? err.message : `Could not fetch FX rate for ${code} → INR`,
      };
    } finally {
      inFlightFx.delete(cacheKey);
    }
  })();

  if (!forceLive) {
    inFlightFx.set(cacheKey, reqPromise);
  }
  return reqPromise;
}
