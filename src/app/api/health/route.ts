import { NextResponse } from "next/server";
import { getSupabasePublicEnv } from "@/lib/supabase/env";

export async function GET() {
  const { isConfigured } = getSupabasePublicEnv();
  return NextResponse.json({
    status: "ok",
    app: "NAGATERRA BOOKS",
    databaseConfigured: isConfigured,
    storageProvider: process.env.STORAGE_PROVIDER || "supabase",
    timestamp: new Date().toISOString(),
  });
}
