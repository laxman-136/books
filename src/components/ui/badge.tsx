import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils/cn";

const badgeVariants = cva(
  "inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium transition-colors",
  {
    variants: {
      variant: {
        default:
          "border-transparent bg-[var(--brand-forest)] text-white",
        gold:
          "border-[var(--brand-gold)]/40 bg-[var(--brand-gold-soft)] text-[var(--text-primary)]",
        secondary:
          "border-[var(--border-default)] bg-[var(--bg-subtle)] text-[var(--text-secondary)]",
        success:
          "border-emerald-600/20 bg-emerald-500/10 text-[var(--status-success)]",
        warning:
          "border-amber-600/20 bg-amber-500/10 text-[var(--status-warning)]",
        danger:
          "border-red-600/20 bg-red-500/10 text-[var(--status-danger)]",
        info:
          "border-sky-600/20 bg-sky-500/10 text-[var(--status-info)]",
      },
    },
    defaultVariants: {
      variant: "secondary",
    },
  }
);

export interface BadgeProps
  extends React.HTMLAttributes<HTMLDivElement>,
    VariantProps<typeof badgeVariants> {}

export function Badge({ className, variant, ...props }: BadgeProps) {
  return <div className={cn(badgeVariants({ variant }), className)} {...props} />;
}
