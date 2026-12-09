"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { ExternalLink, FileUp, Loader2 } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { DataTable } from "@/components/shared/data-table";
import { Badge } from "@/components/ui/badge";

export interface DocumentRow {
  id: string;
  title: string;
  file_name: string;
  mime_type: string;
  size_bytes: number;
  category: string;
  storage_provider: string;
  created_at: string;
}

const CATEGORIES = [
  "sales_invoice",
  "purchase_invoice",
  "payment_receipt",
  "supplier_quotation",
  "customer_quotation",
  "packing_list",
  "shipping_bill",
  "bill_of_lading",
  "certificate",
  "customs_document",
  "bank_statement",
  "expense_receipt",
  "other",
];

export function DocumentsClient({ documents }: { documents: DocumentRow[] }) {
  const router = useRouter();
  const [busy, setBusy] = React.useState(false);
  const [openingId, setOpeningId] = React.useState<string | null>(null);
  const [feedback, setFeedback] = React.useState<{ type: "ok" | "err"; text: string } | null>(null);
  const [title, setTitle] = React.useState("");
  const [category, setCategory] = React.useState("shipping_bill");
  const [file, setFile] = React.useState<File | null>(null);

  const handleUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!file) return;
    setBusy(true);
    setFeedback(null);

    const fd = new FormData();
    fd.append("file", file);
    fd.append("title", title || file.name);
    fd.append("category", category);

    const res = await fetch("/api/documents/upload", { method: "POST", body: fd });
    const data = await res.json();
    setBusy(false);

    if (!res.ok) {
      setFeedback({ type: "err", text: data.error || "Upload failed." });
    } else {
      setFeedback({ type: "ok", text: `Document "${data.document.title}" uploaded securely.` });
      setTitle("");
      setFile(null);
      router.refresh();
    }
  };

  const openSignedUrl = async (id: string) => {
    setOpeningId(id);
    try {
      const res = await fetch(`/api/documents/${id}/signed-url`);
      const data = await res.json();
      if (res.ok && data.signedUrl) {
        window.open(data.signedUrl, "_blank", "noopener,noreferrer");
      } else {
        setFeedback({ type: "err", text: data.error || "Unable to generate signed URL." });
      }
    } finally {
      setOpeningId(null);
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
            <CardTitle>Document Vault</CardTitle>
            <CardDescription>
              Private object storage with PostgreSQL metadata and expiring signed URLs
            </CardDescription>
          </CardHeader>
          <CardContent>
            <DataTable
              data={documents}
              getRowKey={(d) => d.id}
              searchPlaceholder="Search document title, filename, category..."
              searchFilter={(d, q) =>
                d.title.toLowerCase().includes(q) ||
                d.file_name.toLowerCase().includes(q) ||
                d.category.toLowerCase().includes(q)
              }
              emptyMessage="No documents uploaded yet."
              columns={[
                { key: "title", header: "Title", render: (d) => <span className="font-medium text-sm">{d.title}</span> },
                { key: "cat", header: "Category", render: (d) => <Badge variant="secondary" className="capitalize">{d.category.replace(/_/g, " ")}</Badge> },
                { key: "size", header: "Size", align: "right", render: (d) => <span className="text-xs">{(d.size_bytes / 1024).toFixed(1)} KB</span> },
                { key: "prov", header: "Storage", render: (d) => <span className="uppercase text-xs">{d.storage_provider}</span> },
                {
                  key: "act",
                  header: "Access",
                  align: "right",
                  render: (d) => (
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={openingId === d.id}
                      onClick={() => void openSignedUrl(d.id)}
                    >
                      {openingId === d.id ? (
                        <>
                          <Loader2 className="h-3.5 w-3.5 animate-spin" /> Opening...
                        </>
                      ) : (
                        <>
                          <ExternalLink className="h-3.5 w-3.5" /> Signed View
                        </>
                      )}
                    </Button>
                  ),
                },
              ]}
            />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <FileUp className="h-4 w-4 text-[var(--brand-gold)]" />
              Upload Document
            </CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleUpload} className="space-y-3">
              <div className="space-y-1">
                <Label>Document Title</Label>
                <Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. BL #9921 - Cochin to Jebel Ali" />
              </div>
              <div className="space-y-1">
                <Label>Category</Label>
                <Select value={category} onChange={(e) => setCategory(e.target.value)}>
                  {CATEGORIES.map((c) => (
                    <option key={c} value={c}>{c.replace(/_/g, " ")}</option>
                  ))}
                </Select>
              </div>
              <div className="space-y-1">
                <Label>File (PDF, Image, CSV, XLSX · Max 15MB)</Label>
                <Input
                  type="file"
                  required
                  className="file:mr-3 file:rounded file:border-0 file:bg-[var(--bg-subtle)] file:px-2.5 file:py-1 file:text-xs file:font-medium file:text-[var(--text-primary)]"
                  onChange={(e) => setFile(e.target.files?.[0] ?? null)}
                />
              </div>
              <Button type="submit" className="w-full" disabled={busy || !file}>
                {busy ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Uploading...
                  </>
                ) : (
                  "Upload to Private Vault"
                )}
              </Button>
            </form>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
