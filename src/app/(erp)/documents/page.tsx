import { PageHeader } from "@/components/shared/page-header";
import { getErpContext } from "@/lib/services/auth-context";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { DocumentsClient, type DocumentRow } from "@/components/modules/documents-client";

export default async function DocumentsPage() {
  const ctx = await getErpContext();
  const supabase = await createServerSupabaseClient();
  let documents: DocumentRow[] = [];

  if (ctx.organizationId && supabase) {
    const { data } = await supabase
      .from("documents")
      .select("id, title, file_name, mime_type, size_bytes, category, storage_provider, created_at")
      .eq("organization_id", ctx.organizationId)
      .order("created_at", { ascending: false });
    documents = (data ?? []) as DocumentRow[];
  }

  return (
    <div>
      <PageHeader
        title="Documents"
        description="Centralized trade, customs, invoice, and banking document vault with private signed URL access."
        breadcrumbs={[{ label: "Dashboard", href: "/dashboard" }, { label: "Documents" }]}
      />
      <DocumentsClient documents={documents} />
    </div>
  );
}
