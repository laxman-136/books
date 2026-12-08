import { formatCurrency, type DecimalInput } from "@/lib/utils/decimal";
import { cn } from "@/lib/utils/cn";

interface MoneyDisplayProps {
  amount: DecimalInput;
  currency?: string;
  decimals?: number;
  className?: string;
  colorize?: boolean;
}

export function MoneyDisplay({
  amount,
  currency = "INR",
  decimals = 2,
  className,
  colorize = false,
}: MoneyDisplayProps) {
  const num = Number(amount ?? 0);
  const formatted = formatCurrency(amount ?? 0, currency, decimals);
  return (
    <span
      className={cn(
        "tabular-nums font-medium",
        colorize && num > 0 && "text-[var(--status-success)]",
        colorize && num < 0 && "text-[var(--status-danger)]",
        className
      )}
    >
      {formatted}
    </span>
  );
}
