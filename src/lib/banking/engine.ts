import crypto from "crypto";
import { D, equalsMoney, roundMoney } from "@/lib/utils/decimal";

export interface BankCsvMapping {
  dateColumn: string;
  descriptionColumn: string;
  referenceColumn?: string;
  debitColumn?: string;
  creditColumn?: string;
  amountColumn?: string; // Use when bank CSV has single signed amount column
  balanceColumn?: string;
}

export interface ParsedBankStatementLine {
  txnDate: string;
  description: string;
  referenceNo: string;
  debitAmount: string;
  creditAmount: string;
  runningBalance: string | null;
  lineHash: string;
  isDuplicateInBatch: boolean;
}

function splitCsvRow(row: string): string[] {
  const cells: string[] = [];
  let current = "";
  let inQuotes = false;

  for (let i = 0; i < row.length; i++) {
    const ch = row[i]!;
    if (ch === '"') {
      if (inQuotes && row[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === "," && !inQuotes) {
      cells.push(current.trim());
      current = "";
    } else {
      current += ch;
    }
  }
  cells.push(current.trim());
  return cells;
}

function normalizeCsvAmount(raw: string | undefined): string {
  if (!raw) return "0.00";
  const cleaned = raw.replace(/[₹$€£,\s]/g, "").trim();
  if (!cleaned || cleaned === "-") return "0.00";
  return roundMoney(D(cleaned), 2).toFixed(2);
}

function normalizeDate(raw: string): string {
  const trimmed = raw.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return trimmed;
  const ddmmyyyy = /^(\d{2})[/-](\d{2})[/-](\d{4})$/.exec(trimmed);
  if (ddmmyyyy) {
    return `${ddmmyyyy[3]}-${ddmmyyyy[2]}-${ddmmyyyy[1]}`;
  }
  return trimmed;
}

export function parseBankStatementCsv(
  csvText: string,
  mapping: BankCsvMapping
): ParsedBankStatementLine[] {
  const lines = csvText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0);
  if (lines.length < 2) return [];

  const headers = splitCsvRow(lines[0]!).map((h) => h.toLowerCase());
  const colIndex = (name?: string) =>
    name ? headers.findIndex((h) => h === name.trim().toLowerCase()) : -1;

  const dateIdx = colIndex(mapping.dateColumn);
  const descIdx = colIndex(mapping.descriptionColumn);
  const refIdx = colIndex(mapping.referenceColumn);
  const debIdx = colIndex(mapping.debitColumn);
  const credIdx = colIndex(mapping.creditColumn);
  const amtIdx = colIndex(mapping.amountColumn);
  const balIdx = colIndex(mapping.balanceColumn);

  if (dateIdx < 0 || descIdx < 0) {
    throw new Error("Statement CSV is missing mapped Date or Description column.");
  }

  const seenHashes = new Set<string>();
  const result: ParsedBankStatementLine[] = [];

  for (let i = 1; i < lines.length; i++) {
    const row = splitCsvRow(lines[i]!);
    const txnDate = normalizeDate(row[dateIdx] ?? "");
    const description = row[descIdx] ?? "";
    const referenceNo = refIdx >= 0 ? row[refIdx] ?? "" : "";

    let debitAmount = "0.00";
    let creditAmount = "0.00";

    if (amtIdx >= 0) {
      const signed = D(normalizeCsvAmount(row[amtIdx]));
      if (signed.lt(0)) debitAmount = signed.abs().toFixed(2);
      else creditAmount = signed.toFixed(2);
    } else {
      debitAmount = normalizeCsvAmount(debIdx >= 0 ? row[debIdx] : undefined);
      creditAmount = normalizeCsvAmount(credIdx >= 0 ? row[credIdx] : undefined);
    }

    const runningBalance = balIdx >= 0 && row[balIdx] ? normalizeCsvAmount(row[balIdx]) : null;
    const lineHash = crypto
      .createHash("sha256")
      .update(`${txnDate}|${description}|${referenceNo}|${debitAmount}|${creditAmount}|${i}`)
      .digest("hex")
      .slice(0, 24);

    // Content-only hash without row index for duplicate detection
    const contentHash = crypto
      .createHash("sha256")
      .update(`${txnDate}|${description}|${referenceNo}|${debitAmount}|${creditAmount}`)
      .digest("hex")
      .slice(0, 24);

    const isDuplicateInBatch = seenHashes.has(contentHash);
    seenHashes.add(contentHash);

    result.push({
      txnDate,
      description,
      referenceNo,
      debitAmount,
      creditAmount,
      runningBalance,
      lineHash,
      isDuplicateInBatch,
    });
  }

  return result;
}

export interface BookBankLine {
  journalLineId: string;
  entryDate: string;
  description: string;
  reference: string;
  debitBase: string;
  creditBase: string;
}

/**
 * Suggests a reconciliation match between a bank statement line and an unmatched book ledger line.
 * Note: Bank deposit = statement credit = book debit; Bank withdrawal = statement debit = book credit.
 */
export function suggestReconciliationMatch(
  stmt: ParsedBankStatementLine,
  bookLines: BookBankLine[]
): BookBankLine | null {
  const stmtDeposit = D(stmt.creditAmount);
  const stmtWithdrawal = D(stmt.debitAmount);

  return (
    bookLines.find((b) => {
      const bookDebit = D(b.debitBase);
      const bookCredit = D(b.creditBase);
      const amountMatches =
        (stmtDeposit.gt(0) && equalsMoney(stmtDeposit, bookDebit, 2)) ||
        (stmtWithdrawal.gt(0) && equalsMoney(stmtWithdrawal, bookCredit, 2));
      if (!amountMatches) return false;

      const d1 = new Date(stmt.txnDate).getTime();
      const d2 = new Date(b.entryDate).getTime();
      const dayDiff = Math.abs(d1 - d2) / (1000 * 60 * 60 * 24);
      return Number.isFinite(dayDiff) && dayDiff <= 7;
    }) ?? null
  );
}
