"use client";

import * as React from "react";
import Link from "next/link";
import {
  FileSpreadsheet,
  Home,
  Loader2,
  LogOut,
  Moon,
  Plus,
  ReceiptText,
  Search,
  ShoppingBag,
  ShoppingCart,
  Sun,
  Users,
  Wallet,
  X,
} from "lucide-react";
import { cn } from "@/lib/utils/cn";
import { useTheme } from "./theme-provider";
import type { NavItem } from "./erp-shell";

interface MobileLiquidNavProps {
  navItems: NavItem[];
  pathname: string;
  pendingHref: string | null;
  onNavigate: (href: string) => void;
  organizationName: string;
  userEmail?: string;
  isConfigured: boolean;
  onSignOut?: () => Promise<void>;
}

const PRIMARY_SLOTS = [
  { key: "home", label: "Home", href: "/dashboard", icon: Home },
  { key: "sales", label: "Sales", href: "/sales", icon: ShoppingBag },
  { key: "banking", label: "Banking", href: "/banking", icon: Wallet },
] as const;

const QUICK_CREATE_ACTIONS = [
  {
    label: "New Sales Invoice",
    sub: "Tax or export invoice",
    href: "/sales?tab=create",
    icon: ReceiptText,
  },
  {
    label: "Record Purchase Bill",
    sub: "Supplier bill & stock in",
    href: "/purchases?tab=create",
    icon: ShoppingCart,
  },
  {
    label: "Record Expense",
    sub: "Freight, customs or office",
    href: "/expenses",
    icon: Wallet,
  },
  {
    label: "New Journal Entry",
    sub: "Double-entry GL voucher",
    href: "/accounting?tab=compose",
    icon: FileSpreadsheet,
  },
  {
    label: "Add Party",
    sub: "Customer, supplier or CHA",
    href: "/parties",
    icon: Users,
  },
  {
    label: "Add Product",
    sub: "Commodity SKU or service",
    href: "/products",
    icon: ShoppingBag,
  },
];

export function MobileLiquidNav({
  navItems,
  pathname,
  pendingHref,
  onNavigate,
  organizationName,
  userEmail,
  isConfigured,
  onSignOut,
}: MobileLiquidNavProps) {
  const { theme, toggleTheme } = useTheme();
  const [sheet, setSheet] = React.useState<"none" | "apps" | "create">("none");
  const [searchQuery, setSearchQuery] = React.useState("");

  React.useEffect(() => {
    setSheet("none");
    setSearchQuery("");
  }, [pathname]);

  const activeRoute = pendingHref ? pendingHref.split("?")[0]! : pathname;
  const matchedPrimary = PRIMARY_SLOTS.find(
    (s) => activeRoute === s.href || activeRoute.startsWith(`${s.href}/`)
  );
  const currentNavItem = navItems.find(
    (item) => activeRoute === item.href || activeRoute.startsWith(`${item.href}/`)
  );
  const isLauncherActive = sheet === "apps" || (!matchedPrimary && Boolean(currentNavItem));

  const filteredModules = React.useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return navItems;
    return navItems.filter((item) => item.label.toLowerCase().includes(q));
  }, [navItems, searchQuery]);

  const handleNavTap = (href: string) => {
    setSheet("none");
    onNavigate(href);
  };

  return (
    <div className="no-print lg:hidden">
      {/* Frosted Backdrop when any liquid sheet is open */}
      {sheet !== "none" ? (
        <div
          className="fixed inset-0 z-40 bg-black/25 backdrop-blur-[2px] transition-opacity"
          onClick={() => setSheet("none")}
          aria-hidden="true"
        />
      ) : null}

      {/* Liquid Module Launcher & Search Sheet */}
      {sheet === "apps" ? (
        <div
          role="dialog"
          aria-label="Modules and Search"
          className="fixed inset-x-3 bottom-24 z-50 mx-auto max-w-md rounded-3xl border border-white/75 bg-white/88 p-4 text-[var(--text-primary)] shadow-[0_20px_60px_-15px_rgba(16,43,36,0.28)] backdrop-blur-2xl dark:border-white/15 dark:bg-[#11241E]/92"
        >
          <div className="mb-3 flex items-center justify-between gap-2">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-[var(--text-muted)]" />
              <input
                type="search"
                autoFocus
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search ERP modules..."
                className="h-9 w-full rounded-full border border-[var(--border-default)] bg-white/80 pl-9 pr-3 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:ring-2 focus:ring-[var(--brand-gold)] dark:bg-black/25"
              />
            </div>
            <button
              type="button"
              onClick={() => setSheet("none")}
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-black/5 text-[var(--text-secondary)] hover:bg-black/10 dark:bg-white/10 dark:hover:bg-white/20 cursor-pointer"
              aria-label="Close launcher"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="grid max-h-[52vh] grid-cols-3 gap-2 overflow-y-auto py-1">
            {filteredModules.map((item) => {
              const Icon = item.icon;
              const isCurrent = pathname === item.href || pathname.startsWith(`${item.href}/`);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => handleNavTap(item.href)}
                  className={cn(
                    "flex flex-col items-center justify-center gap-1.5 rounded-2xl border p-3 text-center transition-all active:scale-95",
                    isCurrent
                      ? "border-[var(--brand-gold)]/60 bg-[var(--brand-forest)] text-white shadow-sm"
                      : "border-black/5 bg-white/70 text-[var(--text-primary)] hover:bg-white dark:border-white/10 dark:bg-white/5 dark:hover:bg-white/10"
                  )}
                >
                  <Icon
                    className={cn(
                      "h-5 w-5",
                      isCurrent ? "text-[var(--brand-gold)]" : "text-[var(--text-secondary)]"
                    )}
                  />
                  <span className="line-clamp-1 text-[11px] font-medium">{item.label}</span>
                </Link>
              );
            })}
            {filteredModules.length === 0 ? (
              <div className="col-span-3 py-6 text-center text-xs text-[var(--text-muted)]">
                No matching module found.
              </div>
            ) : null}
          </div>

          <div className="mt-3 flex items-center justify-between gap-2 border-t border-[var(--border-default)] pt-3 text-xs">
            <div className="min-w-0">
              <div className="truncate font-semibold">{organizationName}</div>
              {userEmail ? (
                <div className="truncate text-[10px] text-[var(--text-muted)]">{userEmail}</div>
              ) : null}
            </div>
            <div className="flex shrink-0 items-center gap-1.5">
              <button
                type="button"
                onClick={toggleTheme}
                className="flex h-8 w-8 items-center justify-center rounded-full border border-[var(--border-default)] bg-white/70 text-[var(--text-primary)] dark:bg-white/10 cursor-pointer"
                aria-label="Toggle color theme"
              >
                {theme === "light" ? <Moon className="h-3.5 w-3.5" /> : <Sun className="h-3.5 w-3.5" />}
              </button>
              {onSignOut && isConfigured ? (
                <form action={onSignOut}>
                  <button
                    type="submit"
                    className="inline-flex h-8 items-center gap-1 rounded-full border border-[var(--border-default)] bg-white/70 px-3 text-[11px] font-medium text-[var(--status-danger)] dark:bg-white/10 cursor-pointer"
                  >
                    <LogOut className="h-3 w-3" />
                    Sign out
                  </button>
                </form>
              ) : null}
            </div>
          </div>
        </div>
      ) : null}

      {/* Liquid Quick-Create Sheet (+ Button) */}
      {sheet === "create" ? (
        <div
          role="dialog"
          aria-label="Quick Actions"
          className="fixed inset-x-3 bottom-24 z-50 mx-auto max-w-md rounded-3xl border border-white/75 bg-white/90 p-4 text-[var(--text-primary)] shadow-[0_20px_60px_-15px_rgba(16,43,36,0.28)] backdrop-blur-2xl dark:border-white/15 dark:bg-[#11241E]/92"
        >
          <div className="mb-3 flex items-center justify-between px-1">
            <div>
              <div className="text-sm font-semibold">Quick Create</div>
              <div className="text-[11px] text-[var(--text-secondary)]">
                Jump directly into an entry builder
              </div>
            </div>
            <button
              type="button"
              onClick={() => setSheet("none")}
              className="flex h-8 w-8 items-center justify-center rounded-full bg-black/5 text-[var(--text-secondary)] dark:bg-white/10 cursor-pointer"
              aria-label="Close quick create"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          <div className="grid grid-cols-2 gap-2">
            {QUICK_CREATE_ACTIONS.map((act) => {
              const Icon = act.icon;
              return (
                <Link
                  key={act.href}
                  href={act.href}
                  onClick={() => handleNavTap(act.href)}
                  className="flex items-start gap-2.5 rounded-2xl border border-black/5 bg-white/75 p-3 transition-all hover:bg-white active:scale-95 dark:border-white/10 dark:bg-white/5"
                >
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[var(--brand-forest)]/10 text-[var(--brand-forest)] dark:bg-[var(--brand-gold)]/15 dark:text-[var(--brand-gold)]">
                    <Icon className="h-4 w-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="truncate text-xs font-semibold">{act.label}</div>
                    <div className="truncate text-[10px] text-[var(--text-muted)]">{act.sub}</div>
                  </div>
                </Link>
              );
            })}
          </div>
        </div>
      ) : null}

      {/* Floating Liquid Glass Pill + Detached '+' FAB */}
      <nav
        aria-label="Mobile liquid navigation"
        className="pointer-events-none fixed inset-x-0 bottom-4 z-50 flex items-center justify-center gap-3 px-3 pb-[env(safe-area-inset-bottom)]"
      >
        {/* Frosted Pill Capsule */}
        <div className="pointer-events-auto flex items-center gap-1 rounded-full border border-white/75 bg-white/75 p-1.5 shadow-[0_14px_40px_-10px_rgba(16,43,36,0.22),inset_0_1px_1px_rgba(255,255,255,0.95)] backdrop-blur-2xl dark:border-white/15 dark:bg-[#11241E]/85 dark:shadow-[0_14px_40px_-10px_rgba(0,0,0,0.65),inset_0_1px_1px_rgba(255,255,255,0.08)]">
          {PRIMARY_SLOTS.map((slot) => {
            const Icon = slot.icon;
            const isCurrent = pathname === slot.href || pathname.startsWith(`${slot.href}/`);
            const isPendingTarget =
              pendingHref?.split("?")[0] === slot.href && !isCurrent;
            const active =
              sheet === "none" &&
              (pendingHref ? isPendingTarget : isCurrent);

            return (
              <Link
                key={slot.key}
                href={slot.href}
                onClick={() => handleNavTap(slot.href)}
                aria-label={slot.label}
                className={cn(
                  "flex items-center justify-center gap-2 rounded-full transition-all duration-300 ease-out active:scale-95",
                  active
                    ? "bg-white px-4 py-2.5 text-[#102B24] shadow-[0_4px_14px_rgba(16,43,36,0.12)] dark:bg-[#173D32] dark:text-white"
                    : "h-10 w-10 text-[#102B24]/65 hover:bg-white/45 hover:text-[#102B24] dark:text-white/65 dark:hover:bg-white/10 dark:hover:text-white"
                )}
              >
                {isPendingTarget ? (
                  <Loader2 className="h-4 w-4 shrink-0 animate-spin text-[var(--brand-forest)] dark:text-[var(--brand-gold)]" />
                ) : (
                  <Icon
                    className={cn(
                      "h-4 w-4 shrink-0",
                      active ? "stroke-[2.25]" : "stroke-[1.9]"
                    )}
                  />
                )}
                {active ? (
                  <span className="whitespace-nowrap text-xs font-semibold tracking-tight">
                    {slot.label}
                  </span>
                ) : null}
              </Link>
            );
          })}

          {/* Slot 4: Search / All Modules Pill */}
          <button
            type="button"
            onClick={() => setSheet((prev) => (prev === "apps" ? "none" : "apps"))}
            aria-label="Search modules"
            className={cn(
              "flex items-center justify-center gap-2 rounded-full transition-all duration-300 ease-out active:scale-95 cursor-pointer",
              isLauncherActive
                ? "bg-white px-4 py-2.5 text-[#102B24] shadow-[0_4px_14px_rgba(16,43,36,0.12)] dark:bg-[#173D32] dark:text-white"
                : "h-10 w-10 text-[#102B24]/65 hover:bg-white/45 hover:text-[#102B24] dark:text-white/65 dark:hover:bg-white/10 dark:hover:text-white"
            )}
          >
            {pendingHref &&
            !PRIMARY_SLOTS.some((s) => pendingHref.split("?")[0] === s.href) ? (
              <Loader2 className="h-4 w-4 shrink-0 animate-spin text-[var(--brand-forest)] dark:text-[var(--brand-gold)]" />
            ) : (
              <Search className={cn("h-4 w-4 shrink-0", isLauncherActive ? "stroke-[2.25]" : "stroke-[1.9]")} />
            )}
            {isLauncherActive ? (
              <span className="max-w-[92px] truncate text-xs font-semibold tracking-tight">
                {sheet === "apps" ? "Explore" : currentNavItem?.label ?? "Apps"}
              </span>
            ) : null}
          </button>
        </div>

        {/* Detached Floating Circular '+' Button */}
        <button
          type="button"
          onClick={() => setSheet((prev) => (prev === "create" ? "none" : "create"))}
          aria-label={sheet === "create" ? "Close quick create" : "Quick create"}
          className={cn(
            "pointer-events-auto flex h-13 w-13 shrink-0 items-center justify-center rounded-full bg-[var(--brand-forest)] text-white shadow-[0_12px_28px_-6px_rgba(23,61,50,0.55)] ring-1 ring-[var(--brand-gold)]/40 transition-all duration-200 active:scale-90 cursor-pointer",
            sheet === "create" && "bg-[#102B24]"
          )}
        >
          <Plus
            className={cn(
              "h-5 w-5 transition-transform duration-200",
              sheet === "create" ? "rotate-45" : "rotate-0"
            )}
          />
        </button>
      </nav>
    </div>
  );
}
