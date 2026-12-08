import { NextResponse } from "next/server";
import { getErpContext } from "@/lib/services/auth-context";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { getStorageProvider } from "@/lib/storage";

export async function GET(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const ctx = await getErpContext({ requireAuth: false });
    if (!ctx.organizationId) {
      return NextResponse.json({ error: "Authentication required." }, { status: 401 });
    }

    const supabase = await createServerSupabaseClient();
    if (!supabase) {
      return NextResponse.json({ error: "Database unavailable." }, { status: 500 });
    }

    const { data: doc, error } = await supabase
      .from("documents")
      .select("object_key, storage_provider, file_name")
      .eq("id", id)
      .eq("organization_id", ctx.organizationId)
      .single();

    if (error || !doc) {
      return NextResponse.json({ error: "Document not found." }, { status: 404 });
    }

    const storage = getStorageProvider(doc.storage_provider as "supabase" | "r2");
    const signedUrl = await storage.getSignedUrl(doc.object_key, 300);
    return NextResponse.json({ signedUrl, fileName: doc.file_name });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Could not generate signed URL." },
      { status: 500 }
    );
  }
}
