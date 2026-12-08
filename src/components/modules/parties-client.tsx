"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Users } from "lucide-react";
import { INDIAN_STATES } from "@/lib/constants/india";
import { createPartyAction } from "@/lib/services/operations-service";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { DataTable } from "@/components/shared/data-table";
import { MoneyDisplay } from "@/components/shared/money-display";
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
  state_code: string | null;
  country: string;
  currency_code: string;
  opening_balance: string;
  opening_balance_type: string;
}

export function PartiesClient({ parties }: { parties: PartyRow[] }) {
  const router = useRouter();
  const [busy, setBusy] = React.useState(false);
  const [feedback, setFeedback] = React.useState<{ type: "ok" | "err"; text: string } | null>(null);
  const [typeFilter, setTypeFilter] = React.useState("all");

  const [form, setForm] = React.useState({
    code: `PTY-${Date.now().toString().slice(-4)}`,
    partyType: "customer",
    name: "",
    companyName: "",
    email: "",
    phone: "",
    gstin: "",
    stateCode: "27",
    country: "India",
    currencyCode: "INR",
    paymentTermsDays: 30,
    openingBalance: "0",
    openingBalanceType: "debit",
  });

  const filtered = React.useMemo(
    () => (typeFilter === "all" ? parties : parties.filter((p) => p.party_type === typeFilter)),
    [parties, typeFilter]
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setFeedback(null);
    const res = await createPartyAction(form);
    setBusy(false);
    if (res.error) setFeedback({ type: "err", text: res.error });
    else {
      setFeedback({ type: "ok", text: `Party "${form.name}" created.` });
      setForm({
        ...form,
        code: `PTY-${Date.now().toString().slice(-4)}`,
        name: "",
        companyName: "",
        email: "",
        phone: "",
        gstin: "",
      });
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
                <Select
                  value={typeFilter}
                  onChange={(e) => setTypeFilter(e.target.value)}
                  className="w-44"
                >
                  <option value="all">All Party Types</option>
                  <option value="customer">Customers</option>
                  <option value="supplier">Suppliers</option>
                  <option value="both">Both</option>
                  <option value="transporter">Transporters</option>
                  <option value="customs_agent">Customs Agents</option>
                </Select>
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
                      <div className="font-medium text-sm">{p.name}</div>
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
                      <div>{p.gstin || "Unregistered / Export"}</div>
                      <div className="text-[var(--text-muted)]">{p.country} · {p.currency_code}</div>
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
              ]}
            />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Add Party</CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSubmit} className="space-y-3">
              <div className="grid grid-cols-2 gap-2">
                <div className="space-y-1">
                  <Label>Code</Label>
                  <Input required value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value })} />
                </div>
                <div className="space-y-1">
                  <Label>Party Type</Label>
                  <Select value={form.partyType} onChange={(e) => setForm({ ...form, partyType: e.target.value })}>
                    <option value="customer">Customer</option>
                    <option value="supplier">Supplier</option>
                    <option value="both">Customer & Supplier</option>
                    <option value="transporter">Transporter</option>
                    <option value="customs_agent">Customs Agent</option>
                  </Select>
                </div>
              </div>
              <div className="space-y-1">
                <Label>Party Name</Label>
                <Input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="e.g. Spice Route Exports LLC" />
              </div>
              <div className="space-y-1">
                <Label>Company Name</Label>
                <Input value={form.companyName} onChange={(e) => setForm({ ...form, companyName: e.target.value })} />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div className="space-y-1">
                  <Label>Email</Label>
                  <Input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
                </div>
                <div className="space-y-1">
                  <Label>Phone</Label>
                  <Input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div className="space-y-1">
                  <Label>GSTIN (India)</Label>
                  <Input value={form.gstin} onChange={(e) => setForm({ ...form, gstin: e.target.value.toUpperCase() })} placeholder="27AAACN..." />
                </div>
                <div className="space-y-1">
                  <Label>State</Label>
                  <Select value={form.stateCode} onChange={(e) => setForm({ ...form, stateCode: e.target.value })}>
                    {INDIAN_STATES.map((s) => (
                      <option key={s.code} value={s.code}>
                        {s.code} — {s.name}
                      </option>
                    ))}
                  </Select>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div className="space-y-1">
                  <Label>Country</Label>
                  <Input required value={form.country} onChange={(e) => setForm({ ...form, country: e.target.value })} />
                </div>
                <div className="space-y-1">
                  <Label>Currency</Label>
                  <Select value={form.currencyCode} onChange={(e) => setForm({ ...form, currencyCode: e.target.value })}>
                    <option value="INR">INR</option>
                    <option value="USD">USD</option>
                    <option value="EUR">EUR</option>
                    <option value="AED">AED</option>
                    <option value="GBP">GBP</option>
                  </Select>
                </div>
              </div>
              <Button type="submit" className="w-full" disabled={busy}>
                {busy ? "Saving..." : "Save Party"}
              </Button>
            </form>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
