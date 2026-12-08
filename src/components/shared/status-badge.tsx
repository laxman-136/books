import { Badge } from "@/components/ui/badge";

const STATUS_MAP: Record<string, { label: string; variant: "secondary" | "info" | "success" | "danger" | "warning" | "gold" }> = {
  draft: { label: "Draft", variant: "secondary" },
  reviewed: { label: "Reviewed", variant: "info" },
  confirmed: { label: "Confirmed", variant: "info" },
  posted: { label: "Posted", variant: "success" },
  completed: { label: "Completed", variant: "success" },
  delivered: { label: "Delivered", variant: "success" },
  paid: { label: "Paid", variant: "success" },
  reconciled: { label: "Reconciled", variant: "success" },
  partial: { label: "Partial", variant: "warning" },
  partially_invoiced: { label: "Partial", variant: "warning" },
  partially_billed: { label: "Partial", variant: "warning" },
  in_transit: { label: "In Transit", variant: "gold" },
  customs_clearance: { label: "Customs", variant: "warning" },
  dispatched: { label: "Dispatched", variant: "info" },
  goods_prepared: { label: "Prepared", variant: "info" },
  unpaid: { label: "Unpaid", variant: "warning" },
  unmatched: { label: "Unmatched", variant: "warning" },
  overdue: { label: "Overdue", variant: "danger" },
  reversed: { label: "Reversed", variant: "danger" },
  cancelled: { label: "Cancelled", variant: "danger" },
  duplicate: { label: "Duplicate", variant: "danger" },
  open: { label: "Open", variant: "success" },
  closed: { label: "Closed", variant: "secondary" },
};

export function StatusBadge({ status }: { status: string }) {
  const cfg = STATUS_MAP[status] ?? {
    label: status.replace(/_/g, " "),
    variant: "secondary" as const,
  };
  return <Badge variant={cfg.variant}>{cfg.label}</Badge>;
}
