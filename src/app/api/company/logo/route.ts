import { NextResponse } from "next/server";
import {
  getErpContext,
  invalidateErpOrgContextCache,
  invalidateSignedLogoCache,
} from "@/lib/services/auth-context";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { getStorageProvider } from "@/lib/storage";

const MAX_LOGO_BYTES = 2 * 1024 * 1024; // 2 MB
const ALLOWED_LOGO_TYPES = new Set([
  "image/png",
  "image/jpeg",
  "image/webp",
  "image/svg+xml",
]);

export async function POST(req: Request) {
  try {
    const ctx = await getErpContext({ requireAuth: false });
    if (!ctx.organizationId || !ctx.userId) {
      return NextResponse.json({ error: "Authentication required." }, { status: 401 });
    }

    const formData = await req.formData();
    const file = formData.get("file");

    if (!(file instanceof File)) {
      return NextResponse.json({ error: "Select an image file first." }, { status: 400 });
    }
    if (file.size <= 0 || file.size > MAX_LOGO_BYTES) {
      return NextResponse.json({ error: "Logo must be smaller than 2 MB." }, { status: 400 });
    }
    if (!ALLOWED_LOGO_TYPES.has(file.type)) {
      return NextResponse.json(
        { error: "Logo must be PNG, JPG, WebP, or SVG." },
        { status: 400 }
      );
    }

    const supabase = await createServerSupabaseClient();
    if (!supabase) {
      return NextResponse.json({ error: "Database unavailable." }, { status: 500 });
    }

    const { data: existing } = await supabase
      .from("company_settings")
      .select("logo_object_key")
      .eq("organization_id", ctx.organizationId)
      .maybeSingle();

    const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "_");
    const objectKey = `${ctx.organizationId}/branding/${Date.now()}-${safeName}`;
    const bytes = new Uint8Array(await file.arrayBuffer());

    const storage = getStorageProvider();
    await storage.upload({
      objectKey,
      body: bytes,
      contentType: file.type,
    });

    const { error: updErr } = await supabase
      .from("company_settings")
      .update({ logo_object_key: objectKey })
      .eq("organization_id", ctx.organizationId);

    if (updErr) {
      return NextResponse.json({ error: updErr.message }, { status: 500 });
    }

    // Best-effort cleanup of replaced logo
    if (existing?.logo_object_key) {
      invalidateSignedLogoCache(existing.logo_object_key);
      try {
        await storage.delete(existing.logo_object_key);
      } catch {
        // Ignore cleanup failure
      }
    }

    const signedUrl = await storage.getSignedUrl(objectKey, 3600);
    invalidateErpOrgContextCache(ctx.organizationId);
    return NextResponse.json({ logoObjectKey: objectKey, signedUrl });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Logo upload failed." },
      { status: 500 }
    );
  }
}

export async function DELETE() {
  try {
    const ctx = await getErpContext({ requireAuth: false });
    if (!ctx.organizationId || !ctx.userId) {
      return NextResponse.json({ error: "Authentication required." }, { status: 401 });
    }

    const supabase = await createServerSupabaseClient();
    if (!supabase) {
      return NextResponse.json({ error: "Database unavailable." }, { status: 500 });
    }

    const { data: existing } = await supabase
      .from("company_settings")
      .select("logo_object_key")
      .eq("organization_id", ctx.organizationId)
      .maybeSingle();

    const { error } = await supabase
      .from("company_settings")
      .update({ logo_object_key: null })
      .eq("organization_id", ctx.organizationId);

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    if (existing?.logo_object_key) {
      invalidateSignedLogoCache(existing.logo_object_key);
      try {
        const storage = getStorageProvider();
        await storage.delete(existing.logo_object_key);
      } catch {
        // Ignore cleanup failure
      }
    }

    invalidateErpOrgContextCache(ctx.organizationId);
    return NextResponse.json({ success: true });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to remove logo." },
      { status: 500 }
    );
  }
}
