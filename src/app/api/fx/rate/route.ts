import { NextResponse } from "next/server";
import { getErpContext } from "@/lib/services/auth-context";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { roundRate } from "@/lib/utils/decimal";

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const from = (searchParams.get("from") || "USD").trim().toUpperCase();
  const to = (searchParams.get("to") || "INR").trim().toUpperCase();
  const date = searchParams.get("date") || new Date().toISOString().slice(0, 10);
  const forceLive = searchParams.get("live") === "1";

  if (from === to) {
    return NextResponse.json({
      from,
      to,
      rate: "1.000000",
      source: "base_parity",
      effectiveDate: date,
    });
  }

  // 1. Prefer recorded organization exchange rate on or before transaction date unless live refresh requested
  if (!forceLive) {
    try {
      const ctx = await getErpContext({ requireAuth: false });
      const supabase = await createServerSupabaseClient();
      if (ctx.organizationId && supabase) {
        const { data: stored } = await supabase
          .from("exchange_rates")
          .select("rate, effective_date, source")
          .eq("organization_id", ctx.organizationId)
          .eq("from_currency", from)
          .eq("to_currency", to)
          .lte("effective_date", date)
          .order("effective_date", { ascending: false })
          .limit(1)
          .maybeSingle();

        if (stored?.rate) {
          return NextResponse.json({
            from,
            to,
            rate: roundRate(String(stored.rate), 6).toFixed(6),
            source: `org_${stored.source}`,
            effectiveDate: stored.effective_date,
          });
        }
      }
    } catch {
      // Fall through to live FX lookup
    }
  }

  // 2. Fetch live FX reference rate from configurable API or open.er-api.com
  try {
    const customUrl = process.env.EXCHANGE_RATE_API_URL;
    const endpoint = customUrl
      ? `${customUrl}?base=${encodeURIComponent(from)}&symbols=${encodeURIComponent(to)}`
      : `https://open.er-api.com/v6/latest/${encodeURIComponent(from)}`;

    const res = await fetch(endpoint, { next: { revalidate: 1800 } });
    if (!res.ok) {
      return NextResponse.json(
        { error: `FX provider returned HTTP ${res.status}` },
        { status: 502 }
      );
    }

    const payload = (await res.json()) as {
      rates?: Record<string, number>;
      conversion_rates?: Record<string, number>;
      time_last_update_utc?: string;
    };

    const rateVal = payload.rates?.[to] ?? payload.conversion_rates?.[to];
    if (!rateVal || !Number.isFinite(rateVal)) {
      return NextResponse.json(
        { error: `FX rate not available for ${from} → ${to}. Enter rate manually.` },
        { status: 404 }
      );
    }

    return NextResponse.json({
      from,
      to,
      rate: roundRate(rateVal, 6).toFixed(6),
      source: "live_api",
      effectiveDate: date,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Could not fetch live FX rate." },
      { status: 502 }
    );
  }
}
