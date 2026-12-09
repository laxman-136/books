"use server";

import { revalidatePath } from "next/cache";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { getErpContext, invalidateErpOrgContextCache } from "./auth-context";
import { fetchOrganizationAccounts } from "./erp-data";
import { validateJournalEntry } from "@/lib/accounting/engine";
import { journalEntrySchema } from "@/lib/validators/schemas";
import { toDbString } from "@/lib/utils/decimal";

export async function createAndPostJournalAction(input: {
  entryNumber: string;
  entryDate: string;
  entryType: "standard" | "opening" | "contra" | "adjustment" | "reversal" | "closing";
  narration: string;
  postImmediately: boolean;
  lines: { accountId: string; partyId?: string | null; description?: string; debitBase: string; creditBase: string }[];
}) {
  const ctx = await getErpContext({ requireAuth: true });
  if (!ctx.organizationId || !ctx.financialYearId || !ctx.userId) {
    return { error: "Organization context not initialized." };
  }

  const parsed = journalEntrySchema.safeParse(input);
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Invalid journal entry input." };
  }

  const supabase = await createServerSupabaseClient();
  if (!supabase) return { error: "Database connection not configured." };

  const accounts = await fetchOrganizationAccounts(ctx.organizationId);
  const accountsMap = new Map(accounts.map((a) => [a.id, a]));

  const { data: fy } = await supabase
    .from("financial_years")
    .select("start_date, end_date, status, is_locked, locked_until_date")
    .eq("id", ctx.financialYearId)
    .single();

  if (!fy) return { error: "Active financial year not found." };

  const validation = validateJournalEntry(
    {
      entryNumber: parsed.data.entryNumber,
      entryDate: parsed.data.entryDate,
      entryType: parsed.data.entryType,
      status: "draft",
      narration: parsed.data.narration,
      lines: parsed.data.lines,
    },
    accountsMap,
    {
      startDate: fy.start_date,
      endDate: fy.end_date,
      status: fy.status,
      isLocked: fy.is_locked,
      lockedUntilDate: fy.locked_until_date,
    }
  );

  if (!validation.valid) {
    return { error: validation.errors.join(" ") };
  }

  const { data: entry, error: insertErr } = await supabase
    .from("journal_entries")
    .insert({
      organization_id: ctx.organizationId,
      financial_year_id: ctx.financialYearId,
      entry_number: parsed.data.entryNumber,
      entry_date: parsed.data.entryDate,
      entry_type: parsed.data.entryType,
      status: "draft",
      narration: parsed.data.narration,
      created_by: ctx.userId,
    })
    .select("id")
    .single();

  if (insertErr || !entry) {
    return { error: insertErr?.message ?? "Failed to create journal entry." };
  }

  const lineRows = parsed.data.lines.map((l, idx) => ({
    organization_id: ctx.organizationId!,
    journal_entry_id: entry.id,
    line_number: idx + 1,
    account_id: l.accountId,
    party_id: l.partyId || null,
    description: l.description || parsed.data.narration,
    debit_fc: toDbString(l.debitBase, 4),
    credit_fc: toDbString(l.creditBase, 4),
    debit_base: toDbString(l.debitBase, 4),
    credit_base: toDbString(l.creditBase, 4),
  }));

  const { error: linesErr } = await supabase.from("journal_entry_lines").insert(lineRows);
  if (linesErr) {
    return { error: linesErr.message };
  }

  if (input.postImmediately) {
    const { error: postErr } = await supabase.rpc("post_journal_entry", {
      p_entry_id: entry.id,
      p_actor_id: ctx.userId,
    });
    if (postErr) {
      return { error: postErr.message };
    }
  }

  revalidatePath("/accounting");
  revalidatePath("/dashboard");
  revalidatePath("/reports");
  return { success: true, entryId: entry.id };
}

export async function postDraftJournalAction(entryId: string) {
  const ctx = await getErpContext({ requireAuth: true });
  if (!ctx.userId) return { error: "Authentication required." };
  const supabase = await createServerSupabaseClient();
  if (!supabase) return { error: "Database not configured." };

  const { error } = await supabase.rpc("post_journal_entry", {
    p_entry_id: entryId,
    p_actor_id: ctx.userId,
  });
  if (error) return { error: error.message };

  revalidatePath("/accounting");
  revalidatePath("/dashboard");
  revalidatePath("/reports");
  return { success: true };
}

export async function reversePostedJournalAction(entryId: string, reversalDate: string, reason: string) {
  const ctx = await getErpContext({ requireAuth: true });
  if (!ctx.userId) return { error: "Authentication required." };
  const supabase = await createServerSupabaseClient();
  if (!supabase) return { error: "Database not configured." };

  const { error } = await supabase.rpc("reverse_journal_entry", {
    p_entry_id: entryId,
    p_reversal_date: reversalDate,
    p_reason: reason,
    p_actor_id: ctx.userId,
  });
  if (error) return { error: error.message };

  revalidatePath("/accounting");
  revalidatePath("/dashboard");
  revalidatePath("/reports");
  return { success: true };
}

export async function createAccountAction(input: {
  code: string;
  name: string;
  accountType: "asset" | "liability" | "equity" | "income" | "expense";
  category: string;
  normalBalance: "debit" | "credit";
  isBankOrCash?: boolean;
}) {
  const ctx = await getErpContext({ requireAuth: true });
  if (!ctx.organizationId) return { error: "Organization not found." };
  const supabase = await createServerSupabaseClient();
  if (!supabase) return { error: "Database not configured." };

  const { error } = await supabase.from("accounts").insert({
    organization_id: ctx.organizationId,
    code: input.code.trim(),
    name: input.name.trim(),
    account_type: input.accountType,
    category: input.category.trim(),
    normal_balance: input.normalBalance,
    is_bank_or_cash: Boolean(input.isBankOrCash),
  });

  if (error) return { error: error.message };
  revalidatePath("/accounting");
  return { success: true };
}

export async function lockPeriodAction(fyId: string, lockedUntilDate: string) {
  const ctx = await getErpContext({ requireAuth: true });
  if (!ctx.organizationId) return { error: "Organization not found." };
  const supabase = await createServerSupabaseClient();
  if (!supabase) return { error: "Database not configured." };

  const { error } = await supabase
    .from("financial_years")
    .update({ locked_until_date: lockedUntilDate })
    .eq("id", fyId)
    .eq("organization_id", ctx.organizationId);

  if (error) return { error: error.message };
  invalidateErpOrgContextCache(ctx.organizationId);
  revalidatePath("/accounting");
  revalidatePath("/settings");
  return { success: true };
}
