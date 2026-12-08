import { NextResponse } from "next/server";
import { getErpContext } from "@/lib/services/auth-context";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { getStorageProvider } from "@/lib/storage";

const MAX_SIZE_BYTES = 15 * 1024 * 1024; // 15 MB
const ALLOWED_MIME_PREFIXES = ["application/pdf", "image/", "text/csv", "application/vnd.openxmlformats-officedocument"];

export async function POST(req: Request) {
  try {
    const ctx = await getErpContext({ requireAuth: false });
    if (!ctx.organizationId || !ctx.userId) {
      return NextResponse.json({ error: "Authentication required." }, { status: 401 });
    }

    const formData = await req.formData();
    const file = formData.get("file");
    const title = String(formData.get("title") ?? "").trim();
    const category = String(formData.get("category") ?? "other");
    const entityType = String(formData.get("entityType") ?? "").trim() || null;
    const entityId = String(formData.get("entityId") ?? "").trim() || null;

    if (!(file instanceof File)) {
      return NextResponse.json({ error: "No file provided." }, { status: 400 });
    }
    if (file.size <= 0 || file.size > MAX_SIZE_BYTES) {
      return NextResponse.json({ error: "File size must be between 1 byte and 15 MB." }, { status: 400 });
    }
    if (!ALLOWED_MIME_PREFIXES.some((prefix) => file.type.startsWith(prefix))) {
      return NextResponse.json({ error: `Unsupported file type: ${file.type}` }, { status: 400 });
    }

    const bytes = new Uint8Array(await file.arrayBuffer());
    const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "_");
    const objectKey = `${ctx.organizationId}/${category}/${Date.now()}-${safeName}`;

    const storage = getStorageProvider();
    const uploaded = await storage.upload({
      objectKey,
      body: bytes,
      contentType: file.type,
    });

    const supabase = await createServerSupabaseClient();
    if (!supabase) {
      return NextResponse.json({ error: "Database unavailable." }, { status: 500 });
    }

    const { data, error } = await supabase
      .from("documents")
      .insert({
        organization_id: ctx.organizationId,
        title: title || file.name,
        file_name: file.name,
        mime_type: file.type,
        size_bytes: file.size,
        category,
        storage_provider: storage.providerName,
        bucket_name: uploaded.bucket,
        object_key: uploaded.objectKey,
        entity_type: entityType,
        entity_id: entityId,
        uploaded_by: ctx.userId,
      })
      .select("id, title, file_name, category")
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ document: data });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Document upload failed." },
      { status: 500 }
    );
  }
}
