import { ErpShell } from "@/components/layout/erp-shell";
import { getErpContext } from "@/lib/services/auth-context";
import { signOutAction } from "@/app/(auth)/login/actions";

export default async function ErpLayout({ children }: { children: React.ReactNode }) {
  const ctx = await getErpContext({ requireAuth: false, includeLogo: true });

  return (
    <ErpShell
      organizationName={ctx.organizationName}
      companyLogoUrl={ctx.companyLogoUrl}
      financialYearLabel={ctx.financialYearLabel}
      userEmail={ctx.userEmail ?? undefined}
      isConfigured={ctx.isConfigured}
      onSignOut={signOutAction}
    >
      {children}
    </ErpShell>
  );
}
