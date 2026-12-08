"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { INDIAN_STATES } from "@/lib/constants/india";
import { updateCompanySettingsAction } from "@/lib/services/trade-banking-service";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";

interface SettingsClientProps {
  isConfigured: boolean;
  storageProvider: string;
  company: {
    company_name: string;
    trade_name: string | null;
    gstin: string | null;
    pan: string | null;
    iec_code: string | null;
    state_code: string;
    address_line1: string | null;
    city: string | null;
    email: string | null;
    phone: string | null;
    bank_name: string | null;
    bank_account_number: string | null;
    bank_ifsc: string | null;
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
  company,
  app,
}: SettingsClientProps) {
  const router = useRouter();
  const [busy, setBusy] = React.useState(false);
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
    email: company?.email ?? "",
    phone: company?.phone ?? "",
    bankName: company?.bank_name ?? "",
    bankAccountNumber: company?.bank_account_number ?? "",
    bankIfsc: company?.bank_ifsc ?? "",
    invoiceFooter: company?.invoice_footer ?? "Thank you for trading with NAGATERRA.",
    accountingBasis: app?.accounting_basis ?? "accrual",
    allowNegativeStock: app?.allow_negative_stock ?? false,
  });

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setFeedback(null);
    const res = await updateCompanySettingsAction(form);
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

      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Company & Accounting Configuration</CardTitle>
            <CardDescription>
              Configurable business identity, statutory GSTIN/PAN/IEC, and ERP accounting rules
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSave} className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <Label>Company Legal Name</Label>
                  <Input value={form.companyName} onChange={(e) => setForm({ ...form, companyName: e.target.value })} />
                </div>
                <div className="space-y-1">
                  <Label>Trade Name</Label>
                  <Input value={form.tradeName} onChange={(e) => setForm({ ...form, tradeName: e.target.value })} />
                </div>
                <div className="space-y-1">
                  <Label>GSTIN</Label>
                  <Input value={form.gstin} onChange={(e) => setForm({ ...form, gstin: e.target.value.toUpperCase() })} />
                </div>
                <div className="space-y-1">
                  <Label>PAN</Label>
                  <Input value={form.pan} onChange={(e) => setForm({ ...form, pan: e.target.value.toUpperCase() })} />
                </div>
                <div className="space-y-1">
                  <Label>Import Export Code (IEC)</Label>
                  <Input value={form.iecCode} onChange={(e) => setForm({ ...form, iecCode: e.target.value.toUpperCase() })} />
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
                  <Label>Address</Label>
                  <Input value={form.addressLine1} onChange={(e) => setForm({ ...form, addressLine1: e.target.value })} />
                </div>
                <div className="space-y-1">
                  <Label>City</Label>
                  <Input value={form.city} onChange={(e) => setForm({ ...form, city: e.target.value })} />
                </div>
                <div className="space-y-1">
                  <Label>Bank Name</Label>
                  <Input value={form.bankName} onChange={(e) => setForm({ ...form, bankName: e.target.value })} />
                </div>
                <div className="space-y-1">
                  <Label>Bank Account # / IFSC</Label>
                  <div className="flex gap-2">
                    <Input placeholder="Account #" value={form.bankAccountNumber} onChange={(e) => setForm({ ...form, bankAccountNumber: e.target.value })} />
                    <Input placeholder="IFSC" value={form.bankIfsc} onChange={(e) => setForm({ ...form, bankIfsc: e.target.value })} />
                  </div>
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2 border-t border-[var(--border-default)] pt-4">
                <div className="space-y-1">
                  <Label>Default Reporting Basis</Label>
                  <Select value={form.accountingBasis} onChange={(e) => setForm({ ...form, accountingBasis: e.target.value as "accrual" | "cash" })}>
                    <option value="accrual">Accrual Basis</option>
                    <option value="cash">Cash Basis</option>
                  </Select>
                </div>
                <div className="flex items-center justify-between pt-5">
                  <Label>Allow Negative Stock Override</Label>
                  <Switch checked={form.allowNegativeStock} onCheckedChange={(v) => setForm({ ...form, allowNegativeStock: v })} />
                </div>
              </div>

              <Button type="submit" disabled={busy || !isConfigured}>
                {busy ? "Saving..." : "Save Configuration"}
              </Button>
            </form>
          </CardContent>
        </Card>

        <div className="space-y-6">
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
