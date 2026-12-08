import { describe, expect, it } from "vitest";
import {
  buildClosingJournalLines,
  buildReversalLines,
  computeBalanceSheet,
  computeCashFlowStatement,
  computeGeneralLedger,
  computeProfitAndLoss,
  computeRealisedFxGainLoss,
  computeTrialBalance,
  validateJournalEntry,
} from "@/lib/accounting/engine";
import type { AccountRecord, JournalEntryInput, PeriodWindow } from "@/lib/accounting/types";

const ACCOUNTS: AccountRecord[] = [
  { id: "cash", code: "1010", name: "Cash", accountType: "asset", category: "Cash", normalBalance: "debit", isBankOrCash: true, isActive: true },
  { id: "bank", code: "1020", name: "Primary Bank", accountType: "asset", category: "Bank accounts", normalBalance: "debit", isBankOrCash: true, isActive: true },
  { id: "ar", code: "1100", name: "Accounts Receivable", accountType: "asset", category: "Accounts receivable", normalBalance: "debit", isActive: true },
  { id: "inv", code: "1200", name: "Inventory Asset", accountType: "asset", category: "Inventory", normalBalance: "debit", isActive: true },
  { id: "ap", code: "2010", name: "Accounts Payable", accountType: "liability", category: "Accounts payable", normalBalance: "credit", isActive: true },
  { id: "out_igst", code: "2102", name: "Output IGST", accountType: "liability", category: "Output GST", normalBalance: "credit", isActive: true },
  { id: "cap", code: "3010", name: "Owner Capital", accountType: "equity", category: "Owner capital", normalBalance: "credit", isActive: true },
  { id: "re", code: "3030", name: "Retained Earnings", accountType: "equity", category: "Retained earnings", normalBalance: "credit", isActive: true },
  { id: "sales", code: "4010", name: "Domestic Sales", accountType: "income", category: "Domestic sales", normalBalance: "credit", isActive: true },
  { id: "export_sales", code: "4020", name: "Export Sales", accountType: "income", category: "Export sales", normalBalance: "credit", isActive: true },
  { id: "cogs", code: "5010", name: "Cost of Goods Sold", accountType: "expense", category: "Purchases", normalBalance: "debit", isActive: true },
  { id: "freight", code: "5100", name: "Freight & Shipping", accountType: "expense", category: "Freight", normalBalance: "debit", isActive: true },
];

const ACCOUNTS_MAP = new Map(ACCOUNTS.map((a) => [a.id, a]));
const OPEN_FY: PeriodWindow = {
  startDate: "2026-04-01",
  endDate: "2027-03-31",
  status: "open",
  isLocked: false,
  lockedUntilDate: null,
};

describe("Double-Entry Accounting Engine", () => {
  it("rejects unbalanced journal entries and locked periods", () => {
    const unbalanced: JournalEntryInput = {
      entryNumber: "JE-001",
      entryDate: "2026-05-01",
      entryType: "standard",
      status: "draft",
      narration: "Unbalanced test",
      lines: [
        { accountId: "bank", debitBase: "1000.00", creditBase: "0.00" },
        { accountId: "cap", debitBase: "0.00", creditBase: "999.00" },
      ],
    };
    const res = validateJournalEntry(unbalanced, ACCOUNTS_MAP, OPEN_FY);
    expect(res.valid).toBe(false);
    expect(res.errors[0]).toContain("unbalanced");

    const lockedRes = validateJournalEntry(
      {
        ...unbalanced,
        entryDate: "2026-04-15",
        lines: [
          { accountId: "bank", debitBase: "1000.00", creditBase: "0.00" },
          { accountId: "cap", debitBase: "0.00", creditBase: "1000.00" },
        ],
      },
      ACCOUNTS_MAP,
      { ...OPEN_FY, lockedUntilDate: "2026-04-30" }
    );
    expect(lockedRes.valid).toBe(false);
    expect(lockedRes.errors[0]).toContain("locked");
  });

  it("reconciles Trial Balance, P&L, Balance Sheet, and Cash Flow for a realistic trading cycle", () => {
    const entries: JournalEntryInput[] = [
      // 1. Capital infusion ₹5,00,000
      {
        id: "e1",
        entryNumber: "JE-001",
        entryDate: "2026-04-02",
        entryType: "opening",
        status: "posted",
        narration: "Owner capital introduced",
        lines: [
          { accountId: "bank", debitBase: "500000.00", creditBase: "0.00" },
          { accountId: "cap", debitBase: "0.00", creditBase: "500000.00" },
        ],
      },
      // 2. Inventory purchase on credit ₹2,00,000
      {
        id: "e2",
        entryNumber: "JE-002",
        entryDate: "2026-04-10",
        entryType: "purchase",
        status: "posted",
        narration: "Turmeric bulk purchase from Erode Farms",
        lines: [
          { accountId: "inv", debitBase: "200000.00", creditBase: "0.00" },
          { accountId: "ap", debitBase: "0.00", creditBase: "200000.00" },
        ],
      },
      // 3. Domestic credit sale ₹1,50,000 + 5% IGST ₹7,500 = ₹1,57,500; COGS ₹1,00,000
      {
        id: "e3",
        entryNumber: "JE-003",
        entryDate: "2026-04-20",
        entryType: "sales",
        status: "posted",
        narration: "Domestic wholesale invoice INV-001",
        lines: [
          { accountId: "ar", debitBase: "157500.00", creditBase: "0.00" },
          { accountId: "sales", debitBase: "0.00", creditBase: "150000.00" },
          { accountId: "out_igst", debitBase: "0.00", creditBase: "7500.00" },
          { accountId: "cogs", debitBase: "100000.00", creditBase: "0.00" },
          { accountId: "inv", debitBase: "0.00", creditBase: "100000.00" },
        ],
      },
      // 4. Freight paid ₹12,000 via Bank
      {
        id: "e4",
        entryNumber: "JE-004",
        entryDate: "2026-04-22",
        entryType: "expense",
        status: "posted",
        narration: "Freight charges paid",
        lines: [
          { accountId: "freight", debitBase: "12000.00", creditBase: "0.00" },
          { accountId: "bank", debitBase: "0.00", creditBase: "12000.00" },
        ],
      },
      // 5. Partial customer receipt ₹1,00,000
      {
        id: "e5",
        entryNumber: "JE-005",
        entryDate: "2026-04-28",
        entryType: "receipt",
        status: "posted",
        narration: "Customer receipt against INV-001",
        lines: [
          { accountId: "bank", debitBase: "100000.00", creditBase: "0.00" },
          { accountId: "ar", debitBase: "0.00", creditBase: "100000.00" },
        ],
      },
    ];

    for (const e of entries) {
      expect(validateJournalEntry(e, ACCOUNTS_MAP, OPEN_FY).valid).toBe(true);
    }

    const tb = computeTrialBalance(ACCOUNTS, entries, "2026-04-30");
    expect(tb.isBalanced).toBe(true);
    expect(tb.totalDebits).toBe(tb.totalCredits);

    // Accrual P&L: Sales 150,000 - COGS 100,000 = Gross 50,000 - Freight 12,000 = Net 38,000
    const plAccrual = computeProfitAndLoss(ACCOUNTS, entries, {
      fromDate: "2026-04-01",
      toDate: "2026-04-30",
      basis: "accrual",
    });
    expect(plAccrual.totalIncome).toBe("150000.00");
    expect(plAccrual.grossProfit).toBe("50000.00");
    expect(plAccrual.netProfit).toBe("38000.00");

    // Cash-basis P&L derived from settled cash movements (Receipt 100k, Freight 12k)
    const plCash = computeProfitAndLoss(ACCOUNTS, entries, {
      fromDate: "2026-04-01",
      toDate: "2026-04-30",
      basis: "cash",
      cashMovements: [
        { date: "2026-04-28", direction: "inflow", category: "income", accountId: "sales", accountName: "Customer Receipts", amountBase: "100000.00" },
        { date: "2026-04-22", direction: "outflow", category: "expense", accountId: "freight", accountName: "Freight & Shipping", amountBase: "12000.00" },
      ],
    });
    expect(plCash.totalIncome).toBe("100000.00");
    expect(plCash.netProfit).toBe("88000.00");

    // Balance Sheet: Assets = Liabilities + Equity
    const bs = computeBalanceSheet(ACCOUNTS, entries, "2026-04-30");
    expect(bs.isBalanced).toBe(true);
    expect(bs.currentYearProfit).toBe("38000.00");
    expect(bs.totalAssets).toBe(bs.totalLiabilitiesAndEquity);
    // Bank: 500k - 12k + 100k = 588k; AR: 57.5k; Inv: 100k => Total Assets = 745.5k
    expect(bs.totalAssets).toBe("745500.00");

    // Cash Flow reconciles opening 0 -> closing 588,000
    const cf = computeCashFlowStatement(ACCOUNTS, entries, "2026-04-01", "2026-04-30");
    expect(cf.closingCashBalance).toBe("588000.00");

    // General Ledger running balance for AR
    const arLedger = computeGeneralLedger(ACCOUNTS_MAP.get("ar")!, entries);
    expect(arLedger.closingBalance).toBe("57500.00");
    expect(arLedger.balanceSide).toBe("debit");

    // Reversal swaps exact debit/credit
    const revLines = buildReversalLines(entries[3]!.lines);
    const revEntry: JournalEntryInput = {
      entryNumber: "JE-004-REV",
      entryDate: "2026-04-25",
      entryType: "reversal",
      status: "posted",
      narration: "Reverse freight",
      lines: revLines,
    };
    expect(validateJournalEntry(revEntry, ACCOUNTS_MAP, OPEN_FY).valid).toBe(true);
    const glFreight = computeGeneralLedger(ACCOUNTS_MAP.get("freight")!, [...entries, revEntry]);
    expect(glFreight.closingBalance).toBe("0.00");

    // Year-end closing entry balances cleanly
    const closingLines = buildClosingJournalLines(
      ACCOUNTS,
      entries,
      "re",
      "2026-04-01",
      "2027-03-31"
    );
    const closingCheck = validateJournalEntry(
      {
        entryNumber: "JE-CLOSE",
        entryDate: "2027-03-31",
        entryType: "closing",
        status: "draft",
        narration: "FY Closing",
        lines: closingLines,
      },
      ACCOUNTS_MAP,
      OPEN_FY
    );
    expect(closingCheck.valid).toBe(true);
  });

  it("computes realised FX gain and loss accurately", () => {
    // Export receivable booked at 84.00, settled at 85.50 for USD 10,000 => Gain ₹15,000
    const gain = computeRealisedFxGainLoss({
      direction: "receivable",
      foreignAmountSettled: "10000.00",
      originalRate: "84.000000",
      settlementRate: "85.500000",
    });
    expect(gain.isGain).toBe(true);
    expect(gain.fxDifferenceBase).toBe("15000.00");

    // Import payable booked at 84.00, paid at 86.00 for USD 5,000 => Loss ₹10,000
    const loss = computeRealisedFxGainLoss({
      direction: "payable",
      foreignAmountSettled: "5000.00",
      originalRate: "84.000000",
      settlementRate: "86.000000",
    });
    expect(loss.isGain).toBe(false);
    expect(loss.fxDifferenceBase).toBe("-10000.00");
  });
});
