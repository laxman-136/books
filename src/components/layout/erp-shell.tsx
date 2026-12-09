"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  BarChart3,
  BookOpen,
  Building2,
  ChevronLeft,
  ChevronRight,
  FileSpreadsheet,
  FolderOpen,
  Globe2,
  Landmark,
  LayoutDashboard,
  Loader2,
  LogOut,
  Menu,
  Moon,
  Package,
  Receipt,
  Scale,
  Settings,
  ShoppingBag,
  ShoppingCart,
  Sun,
  Users,
  Wallet,
  X,
} from "lucide-react";
import { cn } from "@/lib/utils/cn";
import { useTheme } from "./theme-provider";
import { Button } from "@/components/ui/button";

export interface NavItem {
  label: string;
  href: string;
  icon: React.ComponentType<{ className?: string }>;
}

export const ERP_NAV_ITEMS: NavItem[] = [
  { label: "Dashboard", href: "/dashboard", icon: LayoutDashboard },
  { label: "Sales", href: "/sales", icon: ShoppingBag },
  { label: "Purchases", href: "/purchases", icon: ShoppingCart },
  { label: "Banking", href: "/banking", icon: Landmark },
  { label: "Expenses", href: "/expenses", icon: Wallet },
  { label: "Inventory", href: "/inventory", icon: Package },
  { label: "Products", href: "/products", icon: FileSpreadsheet },
  { label: "Parties", href: "/parties", icon: Users },
  { label: "Import & Export", href: "/import-export", icon: Globe2 },
  { label: "Accounting", href: "/accounting", icon: BookOpen },
  { label: "GST", href: "/gst", icon: Scale },
  { label: "Reports", href: "/reports", icon: BarChart3 },
  { label: "Documents", href: "/documents", icon: FolderOpen },
  { label: "Settings", href: "/settings", icon: Settings },
];

interface ErpShellProps {
  children: React.ReactNode;
  organizationName: string;
  companyLogoUrl?: string | null;
  financialYearLabel: string;
  userEmail?: string;
  isConfigured: boolean;
  onSignOut?: () => Promise<void>;
}

export function ErpShell({
  children,
  organizationName,
  companyLogoUrl,
  financialYearLabel,
  userEmail,
  isConfigured,
  onSignOut,
}: ErpShellProps) {
  const pathname = usePathname();
  const { theme, toggleTheme } = useTheme();
  const [collapsed, setCollapsed] = React.useState(false);
  const [mobileOpen, setMobileOpen] = React.useState(false);
  const [pendingHref, setPendingHref] = React.useState<string | null>(null);

  React.useEffect(() => {
    setMobileOpen(false);
    setPendingHref(null);
  }, [pathname]);

  const isNavigating = pendingHref !== null && pendingHref !== pathname && !pathname.startsWith(`${pendingHref}/`);

  const handleNavClick = (href: string) => {
    if (href === pathname || pathname.startsWith(`${href}/`)) return;
    setPendingHref(href);
  };

  const navContent = (isMobile = false) => (
    <div className="flex h-full flex-col bg-[var(--bg-sidebar)] text-white">
      {/* Brand Mark */}
      <div className="flex h-16 items-center justify-between border-b border-white/10 px-4">
        <Link
          href="/dashboard"
          onClick={() => handleNavClick("/dashboard")}
          className="flex items-center gap-2.5 overflow-hidden"
        >
          {companyLogoUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={companyLogoUrl}
              alt={organizationName}
              className="h-8 w-8 shrink-0 rounded-md bg-white object-contain p-0.5"
            />
          ) : (
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-[var(--brand-gold)] text-[#102B24] font-bold text-sm">
              NT
            </div>
          )}
          {(!collapsed || isMobile) && (
            <div className="truncate">
              <div className="text-sm font-semibold tracking-wider text-white">NAGATERRA</div>
              <div className="text-[10px] font-medium tracking-[0.18em] text-[var(--brand-gold)]">
                BOOKS ERP
              </div>
            </div>
          )}
        </Link>
        {isMobile ? (
          <button
            type="button"
            onClick={() => setMobileOpen(false)}
            className="rounded p-1 text-white/70 hover:bg-white/10 hover:text-white"
            aria-label="Close navigation"
          >
            <X className="h-5 w-5" />
          </button>
        ) : (
          <button
            type="button"
            onClick={() => setCollapsed((c) => !c)}
            className="hidden rounded p-1 text-white/70 hover:bg-white/10 hover:text-white lg:inline-flex cursor-pointer"
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          >
            {collapsed ? <ChevronRight className="h-4 w-4" /> : <ChevronLeft className="h-4 w-4" />}
          </button>
        )}
      </div>

      {/* Navigation Links */}
      <nav className="flex-1 space-y-0.5 overflow-y-auto px-2.5 py-3" aria-label="Primary">
        {ERP_NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const isCurrent = pathname === item.href || pathname.startsWith(`${item.href}/`);
          const isTarget = pendingHref === item.href && !isCurrent;
          const active = pendingHref ? isTarget : isCurrent;
          return (
            <Link
              key={item.href}
              href={item.href}
              onClick={() => handleNavClick(item.href)}
              title={collapsed && !isMobile ? item.label : undefined}
              className={cn(
                "flex items-center gap-3 rounded-md px-3 py-2 text-sm font-medium transition-colors",
                active
                  ? "bg-[var(--brand-forest)] text-white shadow-2xs ring-1 ring-[var(--brand-gold)]/40"
                  : "text-white/75 hover:bg-[var(--bg-sidebar-hover)]/70 hover:text-white"
              )}
            >
              {isTarget ? (
                <Loader2 className="h-4 w-4 shrink-0 animate-spin text-[var(--brand-gold)]" />
              ) : (
                <Icon
                  className={cn(
                    "h-4 w-4 shrink-0",
                    active ? "text-[var(--brand-gold)]" : "text-white/70"
                  )}
                />
              )}
              {(!collapsed || isMobile) && <span className="truncate">{item.label}</span>}
            </Link>
          );
        })}
      </nav>

      {/* Footer Info */}
      <div className="border-t border-white/10 p-3 text-xs text-white/70">
        {(!collapsed || isMobile) && (
          <div className="mb-2 flex items-center gap-2 truncate">
            <Building2 className="h-3.5 w-3.5 shrink-0 text-[var(--brand-gold)]" />
            <span className="truncate font-medium text-white/90">{organizationName}</span>
          </div>
        )}
        {onSignOut && isConfigured ? (
          <form action={onSignOut}>
            <button
              type="submit"
              className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-xs text-white/75 hover:bg-white/10 hover:text-white cursor-pointer"
            >
              <LogOut className="h-3.5 w-3.5 shrink-0" />
              {(!collapsed || isMobile) && <span>Sign out</span>}
            </button>
          </form>
        ) : null}
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen max-w-full overflow-x-hidden bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      {/* Desktop Sidebar */}
      <aside
        className={cn(
          "no-print hidden shrink-0 border-r border-[var(--border-default)] transition-all duration-200 lg:block",
          collapsed ? "w-16" : "w-60"
        )}
      >
        <div className="sticky top-0 h-screen">{navContent(false)}</div>
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen ? (
        <div className="fixed inset-0 z-50 flex lg:hidden no-print">
          <div className="w-64">{navContent(true)}</div>
          <div
            className="flex-1 bg-black/50"
            onClick={() => setMobileOpen(false)}
            aria-hidden="true"
          />
        </div>
      ) : null}

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col overflow-x-hidden">
        <header className="no-print sticky top-0 z-30 flex h-14 items-center justify-between gap-2 border-b border-[var(--border-default)] bg-[var(--bg-surface)]/95 px-3 backdrop-blur-sm sm:px-4 lg:px-6 relative">
          {isNavigating ? (
            <div
              className="pointer-events-none absolute inset-x-0 top-0 h-0.5 overflow-hidden bg-[var(--brand-gold)]/20"
              aria-hidden="true"
            >
              <div className="h-full w-1/2 animate-pulse bg-[var(--brand-gold)]" />
            </div>
          ) : null}
          <div className="flex min-w-0 items-center gap-2 sm:gap-3">
            <Button
              variant="ghost"
              size="icon"
              className="lg:hidden shrink-0"
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation"
            >
              <Menu className="h-5 w-5" />
            </Button>
            <Link
              href="/dashboard"
              onClick={() => handleNavClick("/dashboard")}
              className="flex items-center gap-1.5 lg:hidden shrink-0"
            >
              {companyLogoUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={companyLogoUrl}
                  alt={organizationName}
                  className="h-6 w-6 rounded bg-white object-contain p-0.5 border border-[var(--border-default)]"
                />
              ) : (
                <div className="flex h-6 w-6 items-center justify-center rounded bg-[var(--brand-forest)] text-[var(--brand-gold)] text-[10px] font-bold">
                  NT
                </div>
              )}
              <span className="text-xs font-semibold tracking-wide text-[var(--text-primary)] hidden xs:inline">
                NAGATERRA
              </span>
            </Link>
            <div className="flex min-w-0 items-center gap-2 text-xs">
              <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-[var(--brand-gold)]/40 bg-[var(--brand-gold-soft)] px-2 py-0.5 text-[11px] sm:px-2.5 sm:text-xs font-medium text-[var(--text-primary)]">
                <Receipt className="h-3 w-3 text-[var(--brand-forest)] dark:text-[var(--brand-gold)]" />
                {financialYearLabel}
              </span>
              <span className="hidden text-[var(--text-muted)] sm:inline">Base: INR (₹)</span>
              {!isConfigured ? (
                <Link
                  href="/settings"
                  className="truncate rounded-full bg-amber-500/15 px-2.5 py-0.5 font-medium text-[var(--status-warning)] hover:underline"
                >
                  Setup Pending
                </Link>
              ) : null}
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            {userEmail ? (
              <span className="hidden text-xs text-[var(--text-secondary)] md:inline">
                {userEmail}
              </span>
            ) : null}
            <Button
              variant="outline"
              size="icon"
              onClick={toggleTheme}
              aria-label="Toggle color theme"
              title={theme === "light" ? "Switch to dark mode" : "Switch to light mode"}
            >
              {theme === "light" ? <Moon className="h-4 w-4" /> : <Sun className="h-4 w-4" />}
            </Button>
          </div>
        </header>

        <main className="mx-auto w-full min-w-0 max-w-[1440px] flex-1 p-3 pb-20 sm:p-4 sm:pb-20 lg:p-6 lg:pb-6">
          {children}
        </main>

        {/* Mobile Bottom Quick Navigation Bar */}
        <nav
          aria-label="Mobile quick navigation"
          className="no-print fixed inset-x-0 bottom-0 z-30 flex h-15 items-center justify-around border-t border-[var(--border-default)] bg-[var(--bg-surface)]/95 px-1 backdrop-blur-md lg:hidden"
        >
          {[
            { label: "Dashboard", href: "/dashboard", icon: LayoutDashboard },
            { label: "Sales", href: "/sales", icon: ShoppingBag },
            { label: "Purchases", href: "/purchases", icon: ShoppingCart },
            { label: "Parties", href: "/parties", icon: Users },
          ].map((item) => {
            const Icon = item.icon;
            const isCurrent = pathname === item.href || pathname.startsWith(`${item.href}/`);
            const isTarget = pendingHref === item.href && !isCurrent;
            const active = pendingHref ? isTarget : isCurrent;
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => handleNavClick(item.href)}
                className={cn(
                  "flex min-w-[60px] flex-col items-center justify-center gap-0.5 rounded-md px-2 py-1 text-[10px] font-medium transition-colors",
                  active
                    ? "text-[var(--brand-forest)] dark:text-[var(--brand-gold)]"
                    : "text-[var(--text-secondary)]"
                )}
              >
                {isTarget ? (
                  <Loader2 className="h-4 w-4 animate-spin text-[var(--brand-gold)]" />
                ) : (
                  <Icon className="h-4 w-4" />
                )}
                <span>{item.label}</span>
              </Link>
            );
          })}
          <button
            type="button"
            onClick={() => setMobileOpen(true)}
            className="flex min-w-[60px] flex-col items-center justify-center gap-0.5 rounded-md px-2 py-1 text-[10px] font-medium text-[var(--text-secondary)] cursor-pointer"
          >
            <Menu className="h-4 w-4" />
            <span>More</span>
          </button>
        </nav>
      </div>
    </div>
  );
}
