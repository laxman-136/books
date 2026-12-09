"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { ImagePlus, Trash2 } from "lucide-react";
import { INDIAN_STATES } from "@/lib/constants/india";
import { companySettingsSchema } from "@/lib/validators/schemas";
import { updateCompanySettingsAction } from "@/lib/services/trade-banking-service";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import { PhoneInput } from "@/components/shared/phone-input";

interface SettingsClientProps {
  isConfigured: boolean;
  storageProvider: string;
  initialLogoUrl?: string | null;
  company: {
    company_name: string;
    trade_name: string | null;
    gstin: string | null;
    pan: string | null;
    iec_code: string | null;
    state_code: string;
    address_line1: string | null;
    city: string | null;
    postal_code: string | null;
    email: string | null;
    phone: string | null;
    bank_name: string | null;
    bank_account_number: string | null;
    bank_ifsc: string | null;
    bank_swift: string | null;
    invoice_footer: string | null;
  } | null;
  app: {
    accounting_basis: "accrual" | "cash";
    allow_negative_stock: boolean;
  } | null;
}

const FUTURE_INTEGRATIONS = [
  "Email SMTP Invoice Delivery",
  "WhatsApp Business Notifications",
  "OCR Supplier Bill Scanning",
  "AI Expense Categorization",
  "Automated RBI/ECB Exchange Rate Sync",
  "GSTN E-Invoice / GSTR Filing API",
  "n8n Workflow Webhooks",
];

export function SettingsClient({
  isConfigured,
  storageProvider,
  initialLogoUrl,
  company,
  app,
}: SettingsClientProps) {
  const router = useRouter();
  const [busy, setBusy] = React.useState(false);
  const [logoBusy, setLogoBusy] = React.useState(false);
  const [logoUrl, setLogoUrl] = React.useState<string | null>(initialLogoUrl ?? null);
  const [feedback, setFeedback] = React.useState<{ type: "ok" | "err"; text: string } | null>(null);

  const [form, setForm] = React.useState({
    companyName: company?.company_name ?? "NAGATERRA",
    tradeName: company?.trade_name ?? "NAGATERRA GLOBAL TRADE",
    gstin: company?.gstin ?? "",
    pan: company?.pan ?? "",
    iecCode: company?.iec_code ?? "",
    stateCode: company?.state_code ?? "27",
    addressLine1: company?.address_line1 ?? "",
    city: company?.city ?? "",
    postalCode: company?.postal_code ?? "",
    email: company?.email ?? "",
    phone: company?.phone ?? "",
    bankName: company?.bank_name ?? "",
    bankAccountNumber: company?.bank_account_number ?? "",
    bankIfsc: company?.bank_ifsc ?? "",
    bankSwift: company?.bank_swift ?? "",
    invoiceFooter: company?.invoice_footer ?? "Thank you for trading with NAGATERRA.",
    accountingBasis: app?.accounting_basis ?? "accrual",
    allowNegativeStock: app?.allow_negative_stock ?? false,
  });

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);

    const parsed = companySettingsSchema.safeParse(form);
    if (!parsed.success) {
      setFeedback({
        type: "err",
        text: parsed.error.issues[0]?.message ?? "Please check statutory field formats.",
      });
      return;
    }

    if (parsed.data.gstin && parsed.data.gstin.slice(0, 2) !== parsed.data.stateCode) {
      setFeedback({
        type: "err",
        text: `GSTIN starts with state code ${parsed.data.gstin.slice(0, 2)}, which must match Home State (${parsed.data.stateCode}).`,
      });
      return;
    }

    setBusy(true);
    const res = await updateCompanySettingsAction(parsed.data);
    setBusy(false);
    if (res.error) setFeedback({ type: "err", text: res.error });
    else {
      setFeedback({ type: "ok", text: "Company and accounting settings saved." });
      router.refresh();
    }
  };

  return (
    <div className="space-y-6">
      {feedback ? (
        <div
          className={`rounded-md border px-4 py-2.5 text-sm ${
            feedback.type === "ok"
              ? "border-emerald-600/30 bg-emerald-500/10 text-[var(--status-success)]"
              : "border-red-600/30 bg-red-500/10 text-[var(--status-danger)]"
          }`}
        >
          {feedback.text}
        </div>
      ) : null}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Company & Accounting Configuration</CardTitle>
            <CardDescription>
              Validated Indian statutory identifiers (GSTIN, PAN, IEC, IFSC, Bank A/C) and ERP accounting rules
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="mb-5 flex flex-wrap items-center justify-between gap-4 rounded-lg border border-[var(--border-default)] bg-[var(--bg-subtle)]/60 p-4">
              <div className="flex items-center gap-3">
                {logoUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={logoUrl}
                    alt={form.companyName}
                    className="h-12 w-12 rounded-md border border-[var(--border-default)] bg-white object-contain p-1"
                  />
                ) : (
                  <div className="flex h-12 w-12 items-center justify-center rounded-md bg-[#173D32] text-[#C6A66B] font-bold">
                    NT
                  </div>
                )}
                <div>
                  <div className="text-sm font-semibold">Company Brand Logo</div>
                  <div className="text-xs text-[var(--text-secondary)]">
                    Appears on the ERP sidebar and printable GST/Export invoices (PNG, JPG, WebP, SVG · max 2 MB)
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <label className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-md border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 text-xs font-medium hover:bg-[var(--bg-subtle)]">
                  <ImagePlus className="h-3.5 w-3.5" />
                  <span>{logoBusy ? "Uploading..." : logoUrl ? "Change Logo" : "Upload Logo"}</span>
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp,image/svg+xml"
                    className="hidden"
                    disabled={logoBusy || !isConfigured}
                    onChange={async (e) => {
                      const file = e.target.files?.[0];
                      e.target.value = "";
                      if (!file) return;
                      setLogoBusy(true);
                      setFeedback(null);
                      const fd = new FormData();
                      fd.append("file", file);
                      const res = await fetch("/api/company/logo", { method: "POST", body: fd });
                      const data = await res.json();
                      setLogoBusy(false);
                      if (!res.ok) {
                        setFeedback({ type: "err", text: data.error || "Failed to upload logo." });
                      } else {
                        setLogoUrl(data.signedUrl);
                        setFeedback({ type: "ok", text: "Company logo updated." });
                        router.refresh();
                      }
                    }}
                  />
                </label>
                {logoUrl ? (
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    disabled={logoBusy}
                    onClick={async () => {
                      setLogoBusy(true);
                      setFeedback(null);
                      const res = await fetch("/api/company/logo", { method: "DELETE" });
                      setLogoBusy(false);
                      if (!res.ok) {
                        const data = await res.json();
                        setFeedback({ type: "err", text: data.error || "Failed to remove logo." });
                      } else {
                        setLogoUrl(null);
                        setFeedback({ type: "ok", text: "Company logo reset to default badge." });
                        router.refresh();
                      }
                    }}
                  >
                    <Trash2 className="h-3.5 w-3.5 text-[var(--status-danger)]" />
                  </Button>
                ) : null}
              </div>
            </div>

            <form onSubmit={handleSave} className="space-y-4">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <Label>Company Legal Name</Label>
                  <Input
                    required
                    maxLength={160}
                    value={form.companyName}
                    onChange={(e) => setForm({ ...form, companyName: e.target.value })}
                  />
                </div>
                <div className="space-y-1">
                  <Label>Trade Name</Label>
                  <Input
                    maxLength={160}
                    value={form.tradeName}
                    onChange={(e) => setForm({ ...form, tradeName: e.target.value })}
                  />
                </div>
                <div className="space-y-1">
                  <Label>GSTIN (15 chars)</Label>
                  <Input
                    maxLength={15}
                    placeholder="27AAACN1234F1Z5"
                    value={form.gstin}
                    onChange={(e) => {
                      const val = e.target.value.toUpperCase().replace(/[^0-9A-Z]/g, "");
                      const next = { ...form, gstin: val };
                      // Auto-populate PAN (chars 3..12) if valid length and PAN empty
                      if (val.length >= 12 && !form.pan) {
                        next.pan = val.slice(2, 12);
                      }
                      setForm(next);
                    }}
                  />
                  <p className="text-[10px] text-[var(--text-muted)]">
                    Format: 2-digit state + 10-char PAN + entity + Z + checksum
                  </p>
                </div>
                <div className="space-y-1">
                  <Label>PAN (10 chars)</Label>
                  <Input
                    maxLength={10}
                    placeholder="AAACN1234F"
                    value={form.pan}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        pan: e.target.value.toUpperCase().replace(/[^0-9A-Z]/g, ""),
                      })
                    }
                  />
                  <p className="text-[10px] text-[var(--text-muted)]">
                    Format: 5 letters + 4 digits + 1 letter
                  </p>
                </div>
                <div className="space-y-1">
                  <Label>Import Export Code / IEC (10 chars)</Label>
                  <Input
                    maxLength={10}
                    placeholder="AAACN1234F or 0312345678"
                    value={form.iecCode}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        iecCode: e.target.value.toUpperCase().replace(/[^0-9A-Z]/g, ""),
                      })
                    }
                  />
                  <p className="text-[10px] text-[var(--text-muted)]">
                    DGFT 10-char PAN-based IEC or 10-digit legacy IEC
                  </p>
                </div>
                <div className="space-y-1">
                  <Label>Home State (GST)</Label>
                  <Select value={form.stateCode} onChange={(e) => setForm({ ...form, stateCode: e.target.value })}>
                    {INDIAN_STATES.map((s) => (
                      <option key={s.code} value={s.code}>{s.code} — {s.name}</option>
                    ))}
                  </Select>
                </div>
                <div className="space-y-1">
                  <Label>Registered Address</Label>
                  <Input
                    maxLength={240}
                    value={form.addressLine1}
                    onChange={(e) => setForm({ ...form, addressLine1: e.target.value })}
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div className="space-y-1">
                    <Label>City</Label>
                    <Input
                      maxLength={100}
                      value={form.city}
                      onChange={(e) => setForm({ ...form, city: e.target.value })}
                    />
                  </div>
                  <div className="space-y-1">
                    <Label>PIN Code (6 digits)</Label>
                    <Input
                      maxLength={6}
                      inputMode="numeric"
                      placeholder="400001"
                      value={form.postalCode}
                      onChange={(e) =>
                        setForm({ ...form, postalCode: e.target.value.replace(/[^0-9]/g, "") })
                      }
                    />
                  </div>
                </div>
                <div className="space-y-1">
                  <Label>Business Email</Label>
                  <Input
                    type="email"
                    placeholder="accounts@nagaterraglobaltrade.com"
                    value={form.email}
                    onChange={(e) => setForm({ ...form, email: e.target.value })}
                  />
                </div>
                <div className="space-y-1">
                  <Label>Phone</Label>
                  <PhoneInput
                    value={form.phone}
                    onChange={(nextPhone) => setForm({ ...form, phone: nextPhone })}
                  />
                </div>
                <div className="space-y-1">
                  <Label>Bank Name</Label>
                  <Input
                    maxLength={120}
                    placeholder="HDFC Bank"
                    value={form.bankName}
                    onChange={(e) => setForm({ ...form, bankName: e.target.value })}
                  />
                </div>
                <div className="space-y-1">
                  <Label>Bank Account # (9–18 digits) / IFSC (11 chars)</Label>
                  <div className="grid grid-cols-1 gap-2 sm:flex">
                    <Input
                      maxLength={18}
                      inputMode="numeric"
                      placeholder="Account # (digits)"
                      value={form.bankAccountNumber}
                      onChange={(e) =>
                        setForm({
                          ...form,
                          bankAccountNumber: e.target.value.replace(/[^0-9]/g, ""),
                        })
                      }
                    />
                    <Input
                      maxLength={11}
                      placeholder="HDFC0001234"
                      value={form.bankIfsc}
                      onChange={(e) =>
                        setForm({
                          ...form,
                          bankIfsc: e.target.value.toUpperCase().replace(/[^0-9A-Z]/g, ""),
                        })
                      }
                    />
                  </div>
                </div>
                <div className="space-y-1">
                  <Label>SWIFT / BIC (8 or 11 chars)</Label>
                  <Input
                    maxLength={11}
                    placeholder="HDFCINBB"
                    value={form.bankSwift}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        bankSwift: e.target.value.toUpperCase().replace(/[^0-9A-Z]/g, ""),
                      })
                    }
                  />
                </div>
                <div className="space-y-1">
                  <Label>Invoice Footer Note</Label>
                  <Input
                    maxLength={400}
                    value={form.invoiceFooter}
                    onChange={(e) => setForm({ ...form, invoiceFooter: e.target.value })}
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 border-t border-[var(--border-default)] pt-4 sm:grid-cols-2">
                <div className="space-y-1">
                  <Label>Default Reporting Basis</Label>
                  <Select value={form.accountingBasis} onChange={(e) => setForm({ ...form, accountingBasis: e.target.value as "accrual" | "cash" })}>
                    <option value="accrual">Accrual Basis</option>
                    <option value="cash">Cash Basis</option>
                  </Select>
                </div>
                <div className="flex items-center justify-between pt-2 sm:pt-5">
                  <Label>Allow Negative Stock Override</Label>
                  <Switch checked={form.allowNegativeStock} onCheckedChange={(v) => setForm({ ...form, allowNegativeStock: v })} />
                </div>
              </div>

              <Button type="submit" className="w-full sm:w-auto" disabled={busy || !isConfigured}>
                {busy ? "Saving..." : "Save Configuration"}
              </Button>
            </form>
          </CardContent>
        </Card>

        <div className="min-w-0 space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>Infrastructure & Storage</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2 text-xs">
              <div className="flex justify-between">
                <span>Supabase Database</span>
                <Badge variant={isConfigured ? "success" : "warning"}>
                  {isConfigured ? "Connected" : "Env Pending"}
                </Badge>
              </div>
              <div className="flex justify-between">
                <span>Active Storage Provider</span>
                <Badge variant="gold">{storageProvider.toUpperCase()}</Badge>
              </div>
              <p className="pt-2 text-[var(--text-secondary)]">
                Switch between Supabase Storage and Cloudflare R2 using the server-side{" "}
                <code>STORAGE_PROVIDER</code> environment variable. See <code>README.md</code> for pg_dump backup commands.
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Future Integrations</CardTitle>
              <CardDescription>
                Architectural hooks prepared; explicitly disabled until external credentials are provisioned
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-2 text-xs">
              {FUTURE_INTEGRATIONS.map((name) => (
                <div key={name} className="flex items-center justify-between border-b border-[var(--border-default)] pb-1.5">
                  <span>{name}</span>
                  <Badge variant="secondary">Unavailable</Badge>
                </div>
              ))}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
