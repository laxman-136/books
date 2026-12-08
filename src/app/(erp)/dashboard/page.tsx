import { PageHeader } from "@/components/shared/page-header";
import { getDashboardSummary } from "@/lib/services/erp-data";
import { DashboardClient } from "@/components/modules/dashboard-client";

export default async function DashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ from?: string; to?: string; basis?: string }>;
}) {
  const sp = await searchParams;
  const fromDate = sp.from || "2026-04-01";
  const toDate = sp.to || "2027-03-31";
  const basis = sp.basis === "cash" ? "cash" : "accrual";

  const summary = await getDashboardSummary({ fromDate, toDate, basis });

  return (
    <div>
      <PageHeader
        title="Financial Overview"
        description="Real-time ledger KPIs, cash flow, trade shipments, and compliance posture for NAGATERRA."
        breadcrumbs={[{ label: "NAGATERRA BOOKS" }, { label: "Dashboard" }]}
      />
      <DashboardClient
        summary={summary}
        fromDate={fromDate}
        toDate={toDate}
        basis={basis}
      />
    </div>
  );
}
