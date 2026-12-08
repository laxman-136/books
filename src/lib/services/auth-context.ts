import "server-only";
import { redirect } from "next/navigation";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { getSupabasePublicEnv } from "@/lib/supabase/env";

export interface ErpContext {
  isConfigured: boolean;
  userId: string | null;
  userEmail: string | null;
  organizationId: string | null;
  organizationName: string;
  roleCode: string;
  financialYearId: string | null;
  financialYearCode: string;
  financialYearLabel: string;
  accountingBasis: "accrual" | "cash";
  baseCurrency: string;
}

export async function getErpContext(options?: { requireAuth?: boolean }): Promise<ErpContext> {
  const { isConfigured } = getSupabasePublicEnv();
  if (!isConfigured) {
    return {
      isConfigured: false,
      userId: null,
      userEmail: null,
      organizationId: null,
      organizationName: "NAGATERRA",
      roleCode: "owner",
      financialYearId: null,
      financialYearCode: "FY2026-27",
      financialYearLabel: "FY 2026-27",
      accountingBasis: "accrual",
      baseCurrency: "INR",
    };
  }

  const supabase = await createServerSupabaseClient();
  if (!supabase) {
    return {
      isConfigured: false,
      userId: null,
      userEmail: null,
      organizationId: null,
      organizationName: "NAGATERRA",
      roleCode: "owner",
      financialYearId: null,
      financialYearCode: "FY2026-27",
      financialYearLabel: "FY 2026-27",
      accountingBasis: "accrual",
      baseCurrency: "INR",
    };
  }

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    if (options?.requireAuth) {
      redirect("/login");
    }
    return {
      isConfigured: true,
      userId: null,
      userEmail: null,
      organizationId: null,
      organizationName: "NAGATERRA",
      roleCode: "viewer",
      financialYearId: null,
      financialYearCode: "FY2026-27",
      financialYearLabel: "FY 2026-27",
      accountingBasis: "accrual",
      baseCurrency: "INR",
    };
  }

  let { data: profile } = await supabase
    .from("user_profiles")
    .select("organization_id, roles(code), organizations(name, base_currency)")
    .eq("user_id", user.id)
    .eq("is_active", true)
    .order("is_default", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (!profile) {
    const admin = createAdminSupabaseClient();
    const { data: orgId } = await admin.rpc("bootstrap_organization", {
      p_user_id: user.id,
      p_user_email: user.email ?? "owner@nagaterra.local",
      p_full_name: String(user.user_metadata?.full_name ?? "NAGATERRA Owner"),
      p_org_name: "NAGATERRA",
      p_legal_name: "NAGATERRA GLOBAL TRADE",
    });

    if (orgId) {
      const refreshed = await supabase
        .from("user_profiles")
        .select("organization_id, roles(code), organizations(name, base_currency)")
        .eq("user_id", user.id)
        .eq("organization_id", orgId)
        .maybeSingle();
      profile = refreshed.data;
    }
  }

  const orgId = profile?.organization_id ?? null;
  const orgRel = Array.isArray(profile?.organizations)
    ? profile?.organizations[0]
    : profile?.organizations;
  const roleRel = Array.isArray(profile?.roles) ? profile?.roles[0] : profile?.roles;

  let fyId: string | null = null;
  let fyCode = "FY2026-27";
  let fyLabel = "FY 2026-27";
  let accountingBasis: "accrual" | "cash" = "accrual";

  if (orgId) {
    const [{ data: fy }, { data: appSettings }] = await Promise.all([
      supabase
        .from("financial_years")
        .select("id, code, name")
        .eq("organization_id", orgId)
        .eq("is_current", true)
        .limit(1)
        .maybeSingle(),
      supabase
        .from("application_settings")
        .select("accounting_basis")
        .eq("organization_id", orgId)
        .maybeSingle(),
    ]);

    if (fy) {
      fyId = fy.id;
      fyCode = fy.code;
      fyLabel = fy.code;
    }
    if (appSettings?.accounting_basis === "cash") {
      accountingBasis = "cash";
    }
  }

  return {
    isConfigured: true,
    userId: user.id,
    userEmail: user.email ?? null,
    organizationId: orgId,
    organizationName: orgRel?.name ?? "NAGATERRA",
    roleCode: roleRel?.code ?? "owner",
    financialYearId: fyId,
    financialYearCode: fyCode,
    financialYearLabel: fyLabel,
    accountingBasis,
    baseCurrency: orgRel?.base_currency ?? "INR",
  };
}
