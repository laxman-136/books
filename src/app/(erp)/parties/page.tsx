import { PageHeader } from "@/components/shared/page-header";
import { getErpContext } from "@/lib/services/auth-context";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { PartiesClient, type PartyRow } from "@/components/modules/parties-client";

export default async function PartiesPage() {
  const ctx = await getErpContext();
  const supabase = await createServerSupabaseClient();
  let parties: PartyRow[] = [];

  if (ctx.organizationId && supabase) {
    const { data } = await supabase
      .from("parties")
      .select("id, code, party_type, name, company_name, email, phone, gstin, pan, state_code, state_name, country, currency_code, payment_terms_days, opening_balance, opening_balance_type, is_active")
      .eq("organization_id", ctx.organizationId)
      .order("name");
    parties = (data ?? []) as PartyRow[];
  }

  return (
    <div>
      <PageHeader
        title="Parties"
        description="Unified directory of domestic & international customers, suppliers, transporters, and customs agents."
        breadcrumbs={[{ label: "Dashboard", href: "/dashboard" }, { label: "Parties" }]}
      />
      <PartiesClient parties={parties} />
    </div>
  );
}
