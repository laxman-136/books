import Decimal from "decimal.js";
import { D, equalsMoney, roundMoney, roundRate, sumDecimals } from "@/lib/utils/decimal";
import type {
  AccountRecord,
  BalanceSheetReport,
  CashFlowReport,
  CashMovementRecord,
  JournalEntryInput,
  JournalLineInput,
  LedgerEntryRow,
  PeriodWindow,
  ProfitAndLossLine,
  ProfitAndLossReport,
  TrialBalanceReport,
  TrialBalanceRow,
} from "./types";

export interface JournalValidationResult {
  valid: boolean;
  errors: string[];
  totalDebit: string;
  totalCredit: string;
}

/**
 * Validates all double-entry accounting invariants before a journal can be posted.
 */
export function validateJournalEntry(
  entry: JournalEntryInput,
  accountsById: Map<string, AccountRecord>,
  period?: PeriodWindow
): JournalValidationResult {
  const errors: string[] = [];

  if (!entry.entryDate || !/^\d{4}-\d{2}-\d{2}$/.test(entry.entryDate)) {
    errors.push("Valid entry date (YYYY-MM-DD) is required.");
  }

  if (period) {
    if (period.status === "closed" || period.isLocked) {
      errors.push("Financial year is closed or locked.");
    }
    if (entry.entryDate < period.startDate || entry.entryDate > period.endDate) {
      errors.push(
        `Entry date ${entry.entryDate} is outside financial year (${period.startDate} to ${period.endDate}).`
      );
    }
    if (period.lockedUntilDate && entry.entryDate <= period.lockedUntilDate) {
      errors.push(`Accounting period is locked through ${period.lockedUntilDate}.`);
    }
  }

  if (!entry.lines || entry.lines.length < 2) {
    errors.push("A journal entry requires at least two lines (debit and credit).");
  }

  let totalDebit = new Decimal(0);
  let totalCredit = new Decimal(0);

  entry.lines.forEach((line, idx) => {
    const account = accountsById.get(line.accountId);
    if (!account) {
      errors.push(`Line ${idx + 1}: Referenced account does not exist.`);
    } else if (!account.isActive) {
      errors.push(`Line ${idx + 1}: Account "${account.code} - ${account.name}" is inactive.`);
    }

    const debit = D(line.debitBase);
    const credit = D(line.creditBase);

    if (debit.lt(0) || credit.lt(0)) {
      errors.push(`Line ${idx + 1}: Debit and credit amounts cannot be negative.`);
    }
    if (debit.gt(0) && credit.gt(0)) {
      errors.push(`Line ${idx + 1}: A single line cannot have both debit and credit.`);
    }
    if (debit.eq(0) && credit.eq(0)) {
      errors.push(`Line ${idx + 1}: Line amount must be greater than zero.`);
    }

    totalDebit = totalDebit.plus(debit);
    totalCredit = totalCredit.plus(credit);
  });

  if (totalDebit.lte(0)) {
    errors.push("Total journal amount must be greater than zero.");
  }

  if (!equalsMoney(totalDebit, totalCredit, 4)) {
    errors.push(
      `Journal entry is unbalanced: Total Debit (${roundMoney(totalDebit, 2).toFixed(2)}) != Total Credit (${roundMoney(totalCredit, 2).toFixed(2)}).`
    );
  }

  return {
    valid: errors.length === 0,
    errors,
    totalDebit: roundMoney(totalDebit, 2).toFixed(2),
    totalCredit: roundMoney(totalCredit, 2).toFixed(2),
  };
}

/**
 * Generates exact reversal lines by swapping debits and credits.
 */
export function buildReversalLines(lines: JournalLineInput[]): JournalLineInput[] {
  return lines.map((line) => ({
    ...line,
    description: `Reversal: ${line.description ?? ""}`.trim(),
    debitFc: line.creditFc ?? "0",
    creditFc: line.debitFc ?? "0",
    debitBase: line.creditBase,
    creditBase: line.debitBase,
  }));
}

/**
 * Computes General Ledger running balances for a single account.
 */
export function computeGeneralLedger(
  account: AccountRecord,
  postedEntries: JournalEntryInput[],
  openingDebit = "0",
  openingCredit = "0",
  fromDate?: string,
  toDate?: string
): { rows: LedgerEntryRow[]; closingBalance: string; balanceSide: "debit" | "credit" } {
  const sorted = [...postedEntries]
    .filter((e) => e.status === "posted" || e.status === "reversed")
    .filter((e) => (!fromDate || e.entryDate >= fromDate) && (!toDate || e.entryDate <= toDate))
    .sort((a, b) => a.entryDate.localeCompare(b.entryDate) || a.entryNumber.localeCompare(b.entryNumber));

  // Signed balance: positive means debit balance, negative means credit balance
  let signed = D(openingDebit).minus(D(openingCredit));
  const rows: LedgerEntryRow[] = [];

  for (const entry of sorted) {
    for (const line of entry.lines) {
      if (line.accountId !== account.id) continue;
      const deb = D(line.debitBase);
      const cred = D(line.creditBase);
      signed = signed.plus(deb).minus(cred);

      rows.push({
        entryId: entry.id ?? entry.entryNumber,
        entryNumber: entry.entryNumber,
        entryDate: entry.entryDate,
        entryType: entry.entryType,
        narration: entry.narration,
        description: line.description ?? entry.narration,
        debit: roundMoney(deb, 2).toFixed(2),
        credit: roundMoney(cred, 2).toFixed(2),
        runningBalance: roundMoney(signed.abs(), 2).toFixed(2),
        balanceSide: signed.gte(0) ? "debit" : "credit",
      });
    }
  }

  return {
    rows,
    closingBalance: roundMoney(signed.abs(), 2).toFixed(2),
    balanceSide: signed.gte(0) ? "debit" : "credit",
  };
}

/**
 * Computes Trial Balance strictly from posted journal entries.
 */
export function computeTrialBalance(
  accounts: AccountRecord[],
  postedEntries: JournalEntryInput[],
  asOfDate?: string
): TrialBalanceReport {
  const debitsByAcc = new Map<string, Decimal>();
  const creditsByAcc = new Map<string, Decimal>();

  for (const entry of postedEntries) {
    if (entry.status !== "posted" && entry.status !== "reversed") continue;
    if (asOfDate && entry.entryDate > asOfDate) continue;
    for (const line of entry.lines) {
      debitsByAcc.set(
        line.accountId,
        (debitsByAcc.get(line.accountId) ?? new Decimal(0)).plus(D(line.debitBase))
      );
      creditsByAcc.set(
        line.accountId,
        (creditsByAcc.get(line.accountId) ?? new Decimal(0)).plus(D(line.creditBase))
      );
    }
  }

  const rows: TrialBalanceRow[] = [];
  let grandDebit = new Decimal(0);
  let grandCredit = new Decimal(0);

  for (const acc of [...accounts].sort((a, b) => a.code.localeCompare(b.code))) {
    const deb = debitsByAcc.get(acc.id) ?? new Decimal(0);
    const cred = creditsByAcc.get(acc.id) ?? new Decimal(0);
    if (deb.eq(0) && cred.eq(0)) continue;

    const net = deb.minus(cred);
    grandDebit = grandDebit.plus(deb);
    grandCredit = grandCredit.plus(cred);

    rows.push({
      accountId: acc.id,
      code: acc.code,
      name: acc.name,
      accountType: acc.accountType,
      category: acc.category,
      debitTotal: roundMoney(deb, 2).toFixed(2),
      creditTotal: roundMoney(cred, 2).toFixed(2),
      netBalance: roundMoney(net.abs(), 2).toFixed(2),
      netSide: net.gte(0) ? "debit" : "credit",
    });
  }

  return {
    rows,
    totalDebits: roundMoney(grandDebit, 2).toFixed(2),
    totalCredits: roundMoney(grandCredit, 2).toFixed(2),
    isBalanced: equalsMoney(grandDebit, grandCredit, 2),
  };
}

/**
 * Computes Profit and Loss statement on either Accrual or Cash basis.
 * Cash basis derives strictly from settled cash movements without altering posted accrual entries.
 */
export function computeProfitAndLoss(
  accounts: AccountRecord[],
  postedEntries: JournalEntryInput[],
  options: {
    fromDate: string;
    toDate: string;
    basis: "accrual" | "cash";
    cashMovements?: CashMovementRecord[];
  }
): ProfitAndLossReport {
  const { fromDate, toDate, basis, cashMovements = [] } = options;

  if (basis === "cash") {
    const incomeMap = new Map<string, Decimal>();
    const cogsMap = new Map<string, Decimal>();
    const expenseMap = new Map<string, Decimal>();

    for (const cm of cashMovements) {
      if (cm.date < fromDate || cm.date > toDate) continue;
      const amt = D(cm.amountBase);
      if (cm.category === "income") {
        incomeMap.set(cm.accountName, (incomeMap.get(cm.accountName) ?? new Decimal(0)).plus(amt));
      } else if (cm.category === "cogs") {
        cogsMap.set(cm.accountName, (cogsMap.get(cm.accountName) ?? new Decimal(0)).plus(amt));
      } else {
        expenseMap.set(cm.accountName, (expenseMap.get(cm.accountName) ?? new Decimal(0)).plus(amt));
      }
    }

    const toLines = (map: Map<string, Decimal>, cat: string): ProfitAndLossLine[] =>
      Array.from(map.entries()).map(([name, val], i) => ({
        accountId: `${cat}-${i}`,
        code: "-",
        name,
        category: cat,
        amount: roundMoney(val, 2).toFixed(2),
      }));

    const incomeLines = toLines(incomeMap, "Cash Receipts");
    const cogsLines = toLines(cogsMap, "Cash Purchases / COGS");
    const expenseLines = toLines(expenseMap, "Cash Expenses");

    const totalIncome = sumDecimals(incomeLines.map((l) => l.amount));
    const totalCogs = sumDecimals(cogsLines.map((l) => l.amount));
    const grossProfit = totalIncome.minus(totalCogs);
    const totalExpenses = sumDecimals(expenseLines.map((l) => l.amount));
    const netProfit = grossProfit.minus(totalExpenses);

    return {
      basis: "cash",
      fromDate,
      toDate,
      incomeLines,
      cogsLines,
      expenseLines,
      totalIncome: roundMoney(totalIncome, 2).toFixed(2),
      totalCogs: roundMoney(totalCogs, 2).toFixed(2),
      grossProfit: roundMoney(grossProfit, 2).toFixed(2),
      totalExpenses: roundMoney(totalExpenses, 2).toFixed(2),
      netProfit: roundMoney(netProfit, 2).toFixed(2),
    };
  }

  // Accrual basis from posted journal entries
  const accMap = new Map(accounts.map((a) => [a.id, a]));
  const totals = new Map<string, Decimal>();

  for (const entry of postedEntries) {
    if (entry.status !== "posted" && entry.status !== "reversed") continue;
    if (entry.entryType === "closing") continue; // Exclude year-end closing entry from operational P&L
    if (entry.entryDate < fromDate || entry.entryDate > toDate) continue;

    for (const line of entry.lines) {
      const acc = accMap.get(line.accountId);
      if (!acc || (acc.accountType !== "income" && acc.accountType !== "expense")) continue;

      const signed =
        acc.accountType === "income"
          ? D(line.creditBase).minus(D(line.debitBase))
          : D(line.debitBase).minus(D(line.creditBase));

      totals.set(acc.id, (totals.get(acc.id) ?? new Decimal(0)).plus(signed));
    }
  }

  const incomeLines: ProfitAndLossLine[] = [];
  const cogsLines: ProfitAndLossLine[] = [];
  const expenseLines: ProfitAndLossLine[] = [];

  for (const acc of [...accounts].sort((a, b) => a.code.localeCompare(b.code))) {
    const val = totals.get(acc.id);
    if (!val || val.eq(0)) continue;
    const item: ProfitAndLossLine = {
      accountId: acc.id,
      code: acc.code,
      name: acc.name,
      category: acc.category,
      amount: roundMoney(val, 2).toFixed(2),
    };

    if (acc.accountType === "income") {
      incomeLines.push(item);
    } else if (acc.code === "5010" || acc.category === "Purchases") {
      cogsLines.push(item);
    } else {
      expenseLines.push(item);
    }
  }

  const totalIncome = sumDecimals(incomeLines.map((l) => l.amount));
  const totalCogs = sumDecimals(cogsLines.map((l) => l.amount));
  const grossProfit = totalIncome.minus(totalCogs);
  const totalExpenses = sumDecimals(expenseLines.map((l) => l.amount));
  const netProfit = grossProfit.minus(totalExpenses);

  return {
    basis: "accrual",
    fromDate,
    toDate,
    incomeLines,
    cogsLines,
    expenseLines,
    totalIncome: roundMoney(totalIncome, 2).toFixed(2),
    totalCogs: roundMoney(totalCogs, 2).toFixed(2),
    grossProfit: roundMoney(grossProfit, 2).toFixed(2),
    totalExpenses: roundMoney(totalExpenses, 2).toFixed(2),
    netProfit: roundMoney(netProfit, 2).toFixed(2),
  };
}

/**
 * Computes Balance Sheet as of a given date ensuring Assets = Liabilities + Equity.
 */
export function computeBalanceSheet(
  accounts: AccountRecord[],
  postedEntries: JournalEntryInput[],
  asOfDate: string
): BalanceSheetReport {
  const tb = computeTrialBalance(accounts, postedEntries, asOfDate);
  const accMap = new Map(accounts.map((a) => [a.id, a]));

  const assets: ProfitAndLossLine[] = [];
  const liabilities: ProfitAndLossLine[] = [];
  const equity: ProfitAndLossLine[] = [];
  let netProfit = new Decimal(0);

  for (const row of tb.rows) {
    const acc = accMap.get(row.accountId);
    if (!acc) continue;

    // Signed credit-positive vs debit-positive according to account type
    const debitMinusCredit = D(row.debitTotal).minus(D(row.creditTotal));

    if (acc.accountType === "asset") {
      assets.push({
        accountId: acc.id,
        code: acc.code,
        name: acc.name,
        category: acc.category,
        amount: roundMoney(debitMinusCredit, 2).toFixed(2),
      });
    } else if (acc.accountType === "liability") {
      liabilities.push({
        accountId: acc.id,
        code: acc.code,
        name: acc.name,
        category: acc.category,
        amount: roundMoney(debitMinusCredit.neg(), 2).toFixed(2),
      });
    } else if (acc.accountType === "equity") {
      equity.push({
        accountId: acc.id,
        code: acc.code,
        name: acc.name,
        category: acc.category,
        amount: roundMoney(debitMinusCredit.neg(), 2).toFixed(2),
      });
    } else if (acc.accountType === "income") {
      netProfit = netProfit.plus(debitMinusCredit.neg());
    } else if (acc.accountType === "expense") {
      netProfit = netProfit.minus(debitMinusCredit);
    }
  }

  const totalAssets = sumDecimals(assets.map((a) => a.amount));
  const totalLiabilities = sumDecimals(liabilities.map((l) => l.amount));
  const totalEquityAccounts = sumDecimals(equity.map((e) => e.amount));
  const totalEquity = totalEquityAccounts.plus(netProfit);
  const totalLiabilitiesAndEquity = totalLiabilities.plus(totalEquity);

  return {
    asOfDate,
    assets,
    liabilities,
    equity,
    currentYearProfit: roundMoney(netProfit, 2).toFixed(2),
    totalAssets: roundMoney(totalAssets, 2).toFixed(2),
    totalLiabilities: roundMoney(totalLiabilities, 2).toFixed(2),
    totalEquity: roundMoney(totalEquity, 2).toFixed(2),
    totalLiabilitiesAndEquity: roundMoney(totalLiabilitiesAndEquity, 2).toFixed(2),
    isBalanced: equalsMoney(totalAssets, totalLiabilitiesAndEquity, 2),
  };
}

/**
 * Computes Direct Cash Flow Statement from posted cash/bank ledger movements.
 */
export function computeCashFlowStatement(
  accounts: AccountRecord[],
  postedEntries: JournalEntryInput[],
  fromDate: string,
  toDate: string
): CashFlowReport {
  const cashAccountIds = new Set(
    accounts
      .filter((a) => a.isBankOrCash || a.category === "Cash" || a.category === "Bank accounts")
      .map((a) => a.id)
  );
  const accMap = new Map(accounts.map((a) => [a.id, a]));

  let openingCash = new Decimal(0);
  let operatingInflows = new Decimal(0);
  let operatingOutflows = new Decimal(0);
  let investing = new Decimal(0);
  let financing = new Decimal(0);

  for (const entry of postedEntries) {
    if (entry.status !== "posted" && entry.status !== "reversed") continue;
    if (entry.entryDate > toDate) continue;

    let entryCashDelta = new Decimal(0);
    let touchesFixedAsset = false;
    let touchesEquityOrLoan = false;

    for (const line of entry.lines) {
      if (cashAccountIds.has(line.accountId)) {
        entryCashDelta = entryCashDelta.plus(D(line.debitBase)).minus(D(line.creditBase));
      } else {
        const counterAcc = accMap.get(line.accountId);
        if (counterAcc?.category === "Fixed assets") touchesFixedAsset = true;
        if (counterAcc?.accountType === "equity" || counterAcc?.category === "Loans") {
          touchesEquityOrLoan = true;
        }
      }
    }

    if (entryCashDelta.eq(0)) continue;

    if (entry.entryDate < fromDate) {
      openingCash = openingCash.plus(entryCashDelta);
      continue;
    }

    if (touchesFixedAsset) {
      investing = investing.plus(entryCashDelta);
    } else if (touchesEquityOrLoan) {
      financing = financing.plus(entryCashDelta);
    } else if (entryCashDelta.gt(0)) {
      operatingInflows = operatingInflows.plus(entryCashDelta);
    } else {
      operatingOutflows = operatingOutflows.plus(entryCashDelta.abs());
    }
  }

  const netOperating = operatingInflows.minus(operatingOutflows);
  const netCashChange = netOperating.plus(investing).plus(financing);
  const closingCash = openingCash.plus(netCashChange);

  return {
    fromDate,
    toDate,
    operatingInflows: roundMoney(operatingInflows, 2).toFixed(2),
    operatingOutflows: roundMoney(operatingOutflows, 2).toFixed(2),
    netOperatingCashFlow: roundMoney(netOperating, 2).toFixed(2),
    investingCashFlow: roundMoney(investing, 2).toFixed(2),
    financingCashFlow: roundMoney(financing, 2).toFixed(2),
    netCashChange: roundMoney(netCashChange, 2).toFixed(2),
    openingCashBalance: roundMoney(openingCash, 2).toFixed(2),
    closingCashBalance: roundMoney(closingCash, 2).toFixed(2),
  };
}

/**
 * Generates balanced year-end closing journal lines transferring Income & Expense balances
 * into Retained Earnings.
 */
export function buildClosingJournalLines(
  accounts: AccountRecord[],
  postedEntries: JournalEntryInput[],
  retainedEarningsAccountId: string,
  fromDate: string,
  toDate: string
): JournalLineInput[] {
  const pl = computeProfitAndLoss(accounts, postedEntries, {
    fromDate,
    toDate,
    basis: "accrual",
  });

  const lines: JournalLineInput[] = [];
  for (const inc of pl.incomeLines) {
    const amt = D(inc.amount);
    if (amt.eq(0)) continue;
    lines.push({
      accountId: inc.accountId,
      description: `FY Closing - ${inc.name}`,
      debitBase: amt.gt(0) ? amt.toFixed(4) : "0.0000",
      creditBase: amt.lt(0) ? amt.abs().toFixed(4) : "0.0000",
    });
  }

  for (const exp of [...pl.cogsLines, ...pl.expenseLines]) {
    const amt = D(exp.amount);
    if (amt.eq(0)) continue;
    lines.push({
      accountId: exp.accountId,
      description: `FY Closing - ${exp.name}`,
      debitBase: amt.lt(0) ? amt.abs().toFixed(4) : "0.0000",
      creditBase: amt.gt(0) ? amt.toFixed(4) : "0.0000",
    });
  }

  const net = D(pl.netProfit);
  if (!net.eq(0)) {
    lines.push({
      accountId: retainedEarningsAccountId,
      description: "Transfer net profit/loss to Retained Earnings",
      debitBase: net.lt(0) ? net.abs().toFixed(4) : "0.0000",
      creditBase: net.gt(0) ? net.toFixed(4) : "0.0000",
    });
  }

  return lines;
}

/**
 * Calculates realised FX gain/loss on settling an open foreign-currency receivable or payable.
 * Positive result = FX Gain; Negative result = FX Loss.
 */
export function computeRealisedFxGainLoss(params: {
  direction: "receivable" | "payable";
  foreignAmountSettled: string;
  originalRate: string;
  settlementRate: string;
}): {
  originalBase: string;
  settlementBase: string;
  fxDifferenceBase: string;
  isGain: boolean;
} {
  const qty = D(params.foreignAmountSettled);
  const origBase = roundMoney(qty.times(roundRate(params.originalRate)), 2);
  const settBase = roundMoney(qty.times(roundRate(params.settlementRate)), 2);

  // For receivable: receiving MORE INR than booked = gain
  // For payable: paying LESS INR than booked = gain
  const diff =
    params.direction === "receivable" ? settBase.minus(origBase) : origBase.minus(settBase);

  return {
    originalBase: origBase.toFixed(2),
    settlementBase: settBase.toFixed(2),
    fxDifferenceBase: diff.toFixed(2),
    isGain: diff.gte(0),
  };
}
