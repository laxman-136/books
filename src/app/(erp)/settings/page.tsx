import { PageHeader } from "@/components/shared/page-header";
import { getErpContext, getSignedLogoUrl } from "@/lib/services/auth-context";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { SettingsClient } from "@/components/modules/settings-client";

export default async function SettingsPage() {
  const ctx = await getErpContext();
  const supabase = await createServerSupabaseClient();

  let company = null;
  let app = null;

  if (ctx.organizationId && supabase) {
    const [c, a] = await Promise.all([
      supabase
        .from("company_settings")
        .select("*")
        .eq("organization_id", ctx.organizationId)
        .maybeSingle(),
      supabase
        .from("application_settings")
        .select("accounting_basis, allow_negative_stock")
        .eq("organization_id", ctx.organizationId)
        .maybeSingle(),
    ]);
    company = c.data;
    app = a.data;
  }

  const initialLogoUrl = await getSignedLogoUrl(company?.logo_object_key);

  return (
    <div>
      <PageHeader
        title="Settings"
        description="Company statutory profile, accounting basis, inventory costing rules, storage, and integration status."
        breadcrumbs={[{ label: "Dashboard", href: "/dashboard" }, { label: "Settings" }]}
      />
      <SettingsClient
        isConfigured={ctx.isConfigured}
        storageProvider={process.env.STORAGE_PROVIDER || "supabase"}
        initialLogoUrl={initialLogoUrl}
        company={company}
        app={app}
      />
    </div>
  );
}
