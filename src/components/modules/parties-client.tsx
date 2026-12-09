"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Archive, Loader2, Pencil, RotateCcw, Trash2, Users } from "lucide-react";
import { INDIAN_STATES } from "@/lib/constants/india";
import { COUNTRY_DIAL_CODES } from "@/lib/constants/countries";
import { WORLD_CURRENCIES } from "@/lib/constants/currencies";
import { partySchema } from "@/lib/validators/schemas";
import {
  createPartyAction,
  deleteUnusedPartyAction,
  togglePartyActiveAction,
  updatePartyAction,
} from "@/lib/services/operations-service";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { DataTable } from "@/components/shared/data-table";
import { MoneyDisplay } from "@/components/shared/money-display";
import { PhoneInput } from "@/components/shared/phone-input";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { Badge } from "@/components/ui/badge";

export interface PartyRow {
  id: string;
  code: string;
  party_type: string;
  name: string;
  company_name: string | null;
  email: string | null;
  phone: string | null;
  gstin: string | null;
  pan: string | null;
  state_code: string | null;
  state_name: string | null;
  country: string;
  currency_code: string;
  payment_terms_days: number;
  opening_balance: string;
  opening_balance_type: string;
  is_active: boolean;
}

const PARTY_CODE_PREFIX: Record<string, string> = {
  customer: "CUST",
  supplier: "SUP",
  both: "BOTH",
  transporter: "TRN",
  customs_agent: "CHA",
  service_provider: "SRV",
};

const EUROZONE_ISO2 = new Set([
  "AT", "BE", "HR", "CY", "EE", "FI", "FR", "DE", "GR", "IE",
  "IT", "LV", "LT", "LU", "MT", "NL", "PT", "SK", "SI", "ES",
]);

function suggestCurrencyForCountry(iso2: string): string {
  if (iso2 === "IN") return "INR";
  if (iso2 === "AE") return "AED";
  if (iso2 === "GB") return "GBP";
  if (EUROZONE_ISO2.has(iso2)) return "EUR";
  return "USD";
}

export function PartiesClient({ parties }: { parties: PartyRow[] }) {
  const router = useRouter();
  const formCardRef = React.useRef<HTMLDivElement>(null);
  const [busy, setBusy] = React.useState(false);
  const [archivingId, setArchivingId] = React.useState<string | null>(null);
  const [feedback, setFeedback] = React.useState<{ type: "ok" | "err"; text: string } | null>(null);
  const [typeFilter, setTypeFilter] = React.useState("all");
  const [showArchived, setShowArchived] = React.useState(false);
  const [editingId, setEditingId] = React.useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = React.useState<PartyRow | null>(null);

  const countryOptions = React.useMemo(
    () =>
      COUNTRY_DIAL_CODES.map((c) => (
        <option key={c.iso2} value={c.name}>
          {c.name}
        </option>
      )),
    []
  );

  const currencyOptions = React.useMemo(
    () =>
      WORLD_CURRENCIES.map((c) => (
        <option key={c.code} value={c.code}>
          {c.code} — {c.name}
        </option>
      )),
    []
  );

  const stateOptions = React.useMemo(
    () =>
      INDIAN_STATES.map((s) => (
        <option key={s.code} value={s.code}>
          {s.code} — {s.name}
        </option>
      )),
    []
  );

  const makeBlankForm = () => ({
    code: `CUST-${Date.now().toString().slice(-4)}`,
    partyType: "customer",
    name: "",
    companyName: "",
    email: "",
    phone: "",
    gstin: "",
    pan: "",
    stateCode: "27",
    stateName: "",
    country: "India",
    currencyCode: "INR",
    paymentTermsDays: 30,
    openingBalance: "0",
    openingBalanceType: "debit",
  });

  const [form, setForm] = React.useState(makeBlankForm);

  const isIndia = form.country.trim().toLowerCase() === "india";
  const selectedCountryIso2 =
    COUNTRY_DIAL_CODES.find((c) => c.name.toLowerCase() === form.country.trim().toLowerCase())
      ?.iso2 ?? "IN";

  const handleCountryChange = (nextCountryName: string) => {
    const nextIsIndia = nextCountryName.trim().toLowerCase() === "india";
    const nextIso2 =
      COUNTRY_DIAL_CODES.find((c) => c.name === nextCountryName)?.iso2 ?? "IN";

    setForm({
      ...form,
      country: nextCountryName,
      stateCode: nextIsIndia ? (form.stateCode === "97" ? "27" : form.stateCode) : "97",
      stateName: nextIsIndia ? "" : form.stateName,
      gstin: nextIsIndia ? form.gstin : "",
      pan: nextIsIndia ? form.pan : "",
      currencyCode: suggestCurrencyForCountry(nextIso2),
    });
  };

  const handlePartyTypeChange = (nextType: string) => {
    const isDefaultCode = /^(PTY|CUST|SUP|BOTH|TRN|CHA|SRV)-\d{4}$/.test(form.code);
    const nextPrefix = PARTY_CODE_PREFIX[nextType] ?? "PTY";
    setForm({
      ...form,
      partyType: nextType,
      code: isDefaultCode ? `${nextPrefix}-${form.code.slice(-4)}` : form.code,
    });
  };

  const filtered = React.useMemo(
    () =>
      parties.filter(
        (p) =>
          (showArchived ? true : p.is_active !== false) &&
          (typeFilter === "all" || p.party_type === typeFilter)
      ),
    [parties, typeFilter, showArchived]
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);

    const parsed = partySchema.safeParse(form);
    if (!parsed.success) {
      setFeedback({
        type: "err",
        text: parsed.error.issues[0]?.message ?? "Please check party field formats.",
      });
      return;
    }

    if (
      parsed.data.gstin &&
      parsed.data.country.trim().toLowerCase() === "india" &&
      parsed.data.gstin.slice(0, 2) !== parsed.data.stateCode
    ) {
      setFeedback({
        type: "err",
        text: `GSTIN starts with state code ${parsed.data.gstin.slice(0, 2)}, which must match State (${parsed.data.stateCode}).`,
      });
      return;
    }

    setBusy(true);
    const res = editingId
      ? await updatePartyAction(editingId, parsed.data)
      : await createPartyAction(parsed.data);
    setBusy(false);
    if (res.error) setFeedback({ type: "err", text: res.error });
    else {
      const prefix = PARTY_CODE_PREFIX[parsed.data.partyType] ?? "PTY";
      setFeedback({
        type: "ok",
        text: `Party "${parsed.data.name}" ${editingId ? "updated" : "saved"}.`,
      });
      setEditingId(null);
      setForm({
        ...makeBlankForm(),
        code: `${prefix}-${Date.now().toString().slice(-4)}`,
      });
      router.refresh();
    }
  };

  const startEdit = (p: PartyRow) => {
    setFeedback(null);
    setEditingId(p.id);
    setForm({
      code: p.code,
      partyType: p.party_type,
      name: p.name,
      companyName: p.company_name ?? "",
      email: p.email ?? "",
      phone: p.phone ?? "",
      gstin: p.gstin ?? "",
      pan: p.pan ?? "",
      stateCode: p.state_code ?? "27",
      stateName: p.state_name ?? "",
      country: p.country,
      currencyCode: p.currency_code,
      paymentTermsDays: p.payment_terms_days ?? 30,
      openingBalance: String(Number(p.opening_balance)),
      openingBalanceType: p.opening_balance_type,
    });
    formCardRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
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
            <CardTitle className="flex items-center gap-2">
              <Users className="h-4 w-4 text-[var(--brand-gold)]" />
              Party Directory
            </CardTitle>
            <CardDescription>
              Customers, suppliers, transporters, and customs house agents (CHA)
            </CardDescription>
          </CardHeader>
          <CardContent>
            <DataTable
              data={filtered}
              getRowKey={(p) => p.id}
              searchPlaceholder="Search name, code, GSTIN, country..."
              searchFilter={(p, q) =>
                p.name.toLowerCase().includes(q) ||
                p.code.toLowerCase().includes(q) ||
                (p.gstin ?? "").toLowerCase().includes(q) ||
                p.country.toLowerCase().includes(q)
              }
              toolbarExtra={
                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant={showArchived ? "default" : "outline"}
                    onClick={() => setShowArchived((v) => !v)}
                  >
                    {showArchived ? "Showing Archived" : "Show Archived"}
                  </Button>
                  <Select
                    value={typeFilter}
                    onChange={(e) => setTypeFilter(e.target.value)}
                    className="w-full sm:w-44"
                  >
                    <option value="all">All Party Types</option>
                    <option value="customer">Customers</option>
                    <option value="supplier">Suppliers</option>
                    <option value="both">Both</option>
                    <option value="transporter">Transporters</option>
                    <option value="customs_agent">Customs Agents</option>
                    <option value="service_provider">Service Providers</option>
                  </Select>
                </div>
              }
              columns={[
                { key: "code", header: "Code", render: (p) => <span className="font-mono text-xs">{p.code}</span> },
                {
                  key: "name",
                  header: "Name",
                  sortable: true,
                  sortValue: (p) => p.name,
                  render: (p) => (
                    <div>
                      <div className="flex items-center gap-2 font-medium text-sm">
                        <span className={!p.is_active ? "line-through text-[var(--text-muted)]" : ""}>
                          {p.name}
                        </span>
                        {!p.is_active ? <Badge variant="secondary">Archived</Badge> : null}
                      </div>
                      {p.company_name ? (
                        <div className="text-xs text-[var(--text-muted)]">{p.company_name}</div>
                      ) : null}
                    </div>
                  ),
                },
                {
                  key: "type",
                  header: "Role",
                  render: (p) => <Badge variant="gold" className="capitalize">{p.party_type.replace(/_/g, " ")}</Badge>,
                },
                {
                  key: "gstin",
                  header: "GSTIN / Country",
                  render: (p) => (
                    <div className="text-xs">
                      <div>{p.gstin || (p.country === "India" ? "Unregistered" : "International")}</div>
                      <div className="text-[var(--text-muted)]">
                        {p.state_name ? `${p.state_name}, ` : ""}
                        {p.country} · {p.currency_code}
                      </div>
                    </div>
                  ),
                },
                {
                  key: "ob",
                  header: "Opening",
                  align: "right",
                  render: (p) => (
                    <MoneyDisplay amount={p.opening_balance} currency={p.currency_code} className="text-xs" />
                  ),
                },
                {
                  key: "actions",
                  header: "Actions",
                  align: "right",
                  render: (p) => (
                    <div className="flex justify-end gap-1">
                      <Button
                        size="icon"
                        variant="ghost"
                        title="Edit Party"
                        disabled={busy}
                        onClick={() => startEdit(p)}
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </Button>
                      <Button
                        size="icon"
                        variant="ghost"
                        title={p.is_active ? "Archive / Deactivate Party" : "Reactivate Party"}
                        disabled={busy || archivingId === p.id}
                        onClick={async () => {
                          setArchivingId(p.id);
                          setFeedback(null);
                          const res = await togglePartyActiveAction(p.id, !p.is_active);
                          setArchivingId(null);
                          if (res.error) setFeedback({ type: "err", text: res.error });
                          else {
                            setFeedback({
                              type: "ok",
                              text: p.is_active
                                ? `Party "${p.name}" archived.`
                                : `Party "${p.name}" reactivated.`,
                            });
                            React.startTransition(() => router.refresh());
                          }
                        }}
                      >
                        {archivingId === p.id ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : p.is_active ? (
                          <Archive className="h-3.5 w-3.5" />
                        ) : (
                          <RotateCcw className="h-3.5 w-3.5" />
                        )}
                      </Button>
                      <Button
                        size="icon"
                        variant="ghost"
                        title="Delete Unused Party"
                        disabled={busy}
                        onClick={() => setDeleteTarget(p)}
                      >
                        <Trash2 className="h-3.5 w-3.5 text-[var(--status-danger)]" />
                      </Button>
                    </div>
                  ),
                },
              ]}
            />
          </CardContent>
        </Card>

        <Card
          ref={formCardRef}
          className={editingId ? "ring-2 ring-[var(--brand-gold)]/50" : undefined}
        >
          <CardHeader className="flex flex-row items-center justify-between space-y-0">
            <CardTitle>{editingId ? "Edit Party" : "Add Party"}</CardTitle>
            {editingId ? (
              <Button
                type="button"
                size="sm"
                variant="ghost"
                onClick={() => {
                  setEditingId(null);
                  setForm(makeBlankForm());
                }}
              >
                Cancel
              </Button>
            ) : null}
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSubmit} className="space-y-3">
              <div className="grid grid-cols-2 gap-2">
                <div className="space-y-1">
                  <Label>Code *</Label>
                  <Input
                    required
                    maxLength={32}
                    value={form.code}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        code: e.target.value.toUpperCase().replace(/[^A-Z0-9_-]/g, ""),
                      })
                    }
                  />
                </div>
                <div className="space-y-1">
                  <Label>Party Type</Label>
                  <Select value={form.partyType} onChange={(e) => handlePartyTypeChange(e.target.value)}>
                    <option value="customer">Customer</option>
                    <option value="supplier">Supplier</option>
                    <option value="both">Customer & Supplier</option>
                    <option value="transporter">Transporter</option>
                    <option value="customs_agent">Customs Agent</option>
                    <option value="service_provider">Service Provider</option>
                  </Select>
                </div>
              </div>
              <div className="space-y-1">
                <Label>Party Name *</Label>
                <Input required maxLength={120} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="e.g. Spice Route Exports LLC" />
              </div>
              <div className="space-y-1">
                <Label>Company Name</Label>
                <Input maxLength={160} value={form.companyName} onChange={(e) => setForm({ ...form, companyName: e.target.value })} />
              </div>
              <div className="space-y-1">
                <Label>Email</Label>
                <Input type="email" placeholder="trade@company.com" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
              </div>
              <div className="space-y-1">
                <Label>Phone</Label>
                <PhoneInput
                  value={form.phone}
                  defaultIso2={selectedCountryIso2}
                  onChange={(nextPhone) => setForm({ ...form, phone: nextPhone })}
                />
              </div>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <div className="space-y-1">
                  <Label>Country *</Label>
                  <Select value={form.country} onChange={(e) => handleCountryChange(e.target.value)}>
                    {countryOptions}
                  </Select>
                </div>
                <div className="space-y-1">
                  <Label>Currency</Label>
                  <Select value={form.currencyCode} onChange={(e) => setForm({ ...form, currencyCode: e.target.value })}>
                    {currencyOptions}
                  </Select>
                </div>
              </div>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <div className="space-y-1">
                  <Label>{isIndia ? "State (GST)" : "State / Province / Emirate"}</Label>
                  {isIndia ? (
                    <Select value={form.stateCode} onChange={(e) => setForm({ ...form, stateCode: e.target.value })}>
                      {stateOptions}
                    </Select>
                  ) : (
                    <Input
                      maxLength={100}
                      placeholder="e.g. Dubai / California / Bavaria"
                      value={form.stateName}
                      onChange={(e) => setForm({ ...form, stateName: e.target.value })}
                    />
                  )}
                </div>
                <div className="space-y-1">
                  <Label>Payment Terms (days)</Label>
                  <Input
                    type="number"
                    min={0}
                    max={365}
                    value={form.paymentTermsDays}
                    onChange={(e) => setForm({ ...form, paymentTermsDays: Number(e.target.value) || 0 })}
                  />
                </div>
              </div>
              {isIndia ? (
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <div className="space-y-1">
                    <Label>GSTIN (15 chars, India)</Label>
                    <Input
                      maxLength={15}
                      value={form.gstin}
                      onChange={(e) => {
                        const val = e.target.value.toUpperCase().replace(/[^0-9A-Z]/g, "");
                        const next = { ...form, gstin: val };
                        if (val.length >= 2 && INDIAN_STATES.some((s) => s.code === val.slice(0, 2))) {
                          next.stateCode = val.slice(0, 2);
                        }
                        if (val.length >= 12 && !form.pan) {
                          next.pan = val.slice(2, 12);
                        }
                        setForm(next);
                      }}
                      placeholder="27AAACN1234F1Z5"
                    />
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
                  </div>
                </div>
              ) : (
                <p className="rounded-md bg-[var(--bg-subtle)] px-3 py-2 text-xs text-[var(--text-secondary)]">
                  International party — Indian GSTIN/PAN not applicable. GST Place of Supply is automatically coded as <strong>97 (Other Territory)</strong> for exports &amp; imports.
                </p>
              )}
              <Button type="submit" className="w-full" disabled={busy}>
                {busy ? "Saving..." : editingId ? "Save Changes" : "Save Party"}
              </Button>
            </form>
          </CardContent>
        </Card>
      </div>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => !open && setDeleteTarget(null)}
        title={`Delete Party "${deleteTarget?.name ?? ""}"?`}
        description="Permanent deletion is only allowed when the party has zero invoices, bills, payments, expenses, shipments, or journal entries. Otherwise, use Archive to preserve your ledger and GST trail."
        confirmLabel="Delete Permanently"
        confirmTextMatch={deleteTarget?.name}
        destructive
        loading={busy}
        onConfirm={async () => {
          if (!deleteTarget) return;
          setBusy(true);
          setFeedback(null);
          const res = await deleteUnusedPartyAction(deleteTarget.id);
          setBusy(false);
          setDeleteTarget(null);
          if (res.error) setFeedback({ type: "err", text: res.error });
          else {
            setFeedback({ type: "ok", text: `Unused party "${deleteTarget.name}" deleted.` });
            router.refresh();
          }
        }}
      />
    </div>
  );
}
