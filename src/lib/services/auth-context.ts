import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { getSupabasePublicEnv } from "@/lib/supabase/env";
import { getStorageProvider } from "@/lib/storage";

export interface ErpContext {
  isConfigured: boolean;
  userId: string | null;
  userEmail: string | null;
  organizationId: string | null;
  organizationName: string;
  companyLogoUrl: string | null;
  roleCode: string;
  financialYearId: string | null;
  financialYearCode: string;
  financialYearLabel: string;
  accountingBasis: "accrual" | "cash";
  baseCurrency: string;
}

const SIGNED_LOGO_CACHE_TTL_MS = 15 * 60 * 1000;
const signedLogoCache = new Map<string, { url: string; expiresAt: number }>();

export function invalidateSignedLogoCache(objectKey?: string | null) {
  if (!objectKey) {
    signedLogoCache.clear();
    return;
  }
  signedLogoCache.delete(objectKey);
}

export async function getSignedLogoUrl(objectKey: string | null | undefined): Promise<string | null> {
  if (!objectKey) return null;
  const cached = signedLogoCache.get(objectKey);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.url;
  }
  try {
    const storage = getStorageProvider();
    const url = await storage.getSignedUrl(objectKey, 3600);
    if (url) {
      signedLogoCache.set(objectKey, {
        url,
        expiresAt: Date.now() + SIGNED_LOGO_CACHE_TTL_MS,
      });
    }
    return url;
  } catch {
    return null;
  }
}

interface CoreErpContext extends Omit<ErpContext, "companyLogoUrl"> {
  logoObjectKey: string | null;
}

const getCoreErpContext = cache(async (): Promise<CoreErpContext> => {
  const { isConfigured } = getSupabasePublicEnv();
  if (!isConfigured) {
    return {
      isConfigured: false,
      userId: null,
      userEmail: null,
      organizationId: null,
      organizationName: "NAGATERRA",
      logoObjectKey: null,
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
      logoObjectKey: null,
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
    return {
      isConfigured: true,
      userId: null,
      userEmail: null,
      organizationId: null,
      organizationName: "NAGATERRA",
      logoObjectKey: null,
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
  let logoObjectKey: string | null = null;

  if (orgId) {
    const [{ data: fy }, { data: appSettings }, { data: compSettings }] = await Promise.all([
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
      supabase
        .from("company_settings")
        .select("logo_object_key")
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
    logoObjectKey = compSettings?.logo_object_key ?? null;
  }

  return {
    isConfigured: true,
    userId: user.id,
    userEmail: user.email ?? null,
    organizationId: orgId,
    organizationName: orgRel?.name ?? "NAGATERRA",
    logoObjectKey,
    roleCode: roleRel?.code ?? "owner",
    financialYearId: fyId,
    financialYearCode: fyCode,
    financialYearLabel: fyLabel,
    accountingBasis,
    baseCurrency: orgRel?.base_currency ?? "INR",
  };
});

export async function getErpContext(options?: {
  requireAuth?: boolean;
  includeLogo?: boolean;
}): Promise<ErpContext> {
  const core = await getCoreErpContext();
  if (options?.requireAuth && core.isConfigured && !core.userId) {
    redirect("/login");
  }

  const companyLogoUrl = options?.includeLogo
    ? await getSignedLogoUrl(core.logoObjectKey)
    : null;

  return {
    isConfigured: core.isConfigured,
    userId: core.userId,
    userEmail: core.userEmail,
    organizationId: core.organizationId,
    organizationName: core.organizationName,
    companyLogoUrl,
    roleCode: core.roleCode,
    financialYearId: core.financialYearId,
    financialYearCode: core.financialYearCode,
    financialYearLabel: core.financialYearLabel,
    accountingBasis: core.accountingBasis,
    baseCurrency: core.baseCurrency,
  };
}
