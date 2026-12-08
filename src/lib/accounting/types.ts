export type AccountType = "asset" | "liability" | "equity" | "income" | "expense";
export type NormalBalance = "debit" | "credit";
export type JournalStatus = "draft" | "reviewed" | "posted" | "reversed";
export type JournalEntryType =
  | "standard"
  | "opening"
  | "contra"
  | "adjustment"
  | "reversal"
  | "closing"
  | "sales"
  | "purchase"
  | "receipt"
  | "payment"
  | "expense"
  | "landed_cost"
  | "fx_revaluation"
  | "stock_adjustment";

export interface AccountRecord {
  id: string;
  code: string;
  name: string;
  accountType: AccountType;
  category: string;
  normalBalance: NormalBalance;
  isBankOrCash?: boolean;
  isActive: boolean;
}

export interface JournalLineInput {
  accountId: string;
  partyId?: string | null;
  description?: string;
  currencyCode?: string;
  exchangeRate?: string;
  debitFc?: string;
  creditFc?: string;
  debitBase: string;
  creditBase: string;
}

export interface JournalEntryInput {
  id?: string;
  entryNumber: string;
  entryDate: string; // YYYY-MM-DD
  entryType: JournalEntryType;
  status: JournalStatus;
  currencyCode?: string;
  exchangeRate?: string;
  narration: string;
  lines: JournalLineInput[];
}

export interface PeriodWindow {
  startDate: string;
  endDate: string;
  status: "open" | "closed";
  isLocked: boolean;
  lockedUntilDate?: string | null;
}

export interface TrialBalanceRow {
  accountId: string;
  code: string;
  name: string;
  accountType: AccountType;
  category: string;
  debitTotal: string;
  creditTotal: string;
  netBalance: string;
  netSide: NormalBalance;
}

export interface TrialBalanceReport {
  rows: TrialBalanceRow[];
  totalDebits: string;
  totalCredits: string;
  isBalanced: boolean;
}

export interface LedgerEntryRow {
  entryId: string;
  entryNumber: string;
  entryDate: string;
  entryType: JournalEntryType;
  narration: string;
  description: string;
  debit: string;
  credit: string;
  runningBalance: string;
  balanceSide: NormalBalance;
}

export interface CashMovementRecord {
  date: string;
  direction: "inflow" | "outflow";
  category: "income" | "cogs" | "expense";
  accountId: string;
  accountName: string;
  amountBase: string;
}

export interface ProfitAndLossLine {
  accountId: string;
  code: string;
  name: string;
  category: string;
  amount: string;
}

export interface ProfitAndLossReport {
  basis: "accrual" | "cash";
  fromDate: string;
  toDate: string;
  incomeLines: ProfitAndLossLine[];
  cogsLines: ProfitAndLossLine[];
  expenseLines: ProfitAndLossLine[];
  totalIncome: string;
  totalCogs: string;
  grossProfit: string;
  totalExpenses: string;
  netProfit: string;
}

export interface BalanceSheetReport {
  asOfDate: string;
  assets: ProfitAndLossLine[];
  liabilities: ProfitAndLossLine[];
  equity: ProfitAndLossLine[];
  currentYearProfit: string;
  totalAssets: string;
  totalLiabilities: string;
  totalEquity: string;
  totalLiabilitiesAndEquity: string;
  isBalanced: boolean;
}

export interface CashFlowReport {
  fromDate: string;
  toDate: string;
  operatingInflows: string;
  operatingOutflows: string;
  netOperatingCashFlow: string;
  investingCashFlow: string;
  financingCashFlow: string;
  netCashChange: string;
  openingCashBalance: string;
  closingCashBalance: string;
}
