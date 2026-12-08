import { describe, expect, it } from "vitest";
import { parseBankStatementCsv, suggestReconciliationMatch } from "@/lib/banking/engine";

describe("Banking CSV Parser & Reconciliation Engine", () => {
  it("parses CSV statements, detects duplicates, and suggests matching ledger entries", () => {
    const csv = [
      "Date,Description,Ref,Debit,Credit,Balance",
      '05-04-2026,"NEFT INVOICE INV-001",UTR12345,,100000.00,600000.00',
      '05-04-2026,"NEFT INVOICE INV-001",UTR12345,,100000.00,700000.00',
      '06-04-2026,"CHA CLEARANCE FEE",CHQ88,12500.00,,687500.00',
    ].join("\n");

    const parsed = parseBankStatementCsv(csv, {
      dateColumn: "Date",
      descriptionColumn: "Description",
      referenceColumn: "Ref",
      debitColumn: "Debit",
      creditColumn: "Credit",
      balanceColumn: "Balance",
    });

    expect(parsed).toHaveLength(3);
    expect(parsed[0]!.txnDate).toBe("2026-04-05");
    expect(parsed[0]!.isDuplicateInBatch).toBe(false);
    expect(parsed[1]!.isDuplicateInBatch).toBe(true);

    const match = suggestReconciliationMatch(parsed[0]!, [
      {
        journalLineId: "jl-1",
        entryDate: "2026-04-06",
        description: "Receipt INV-001",
        reference: "UTR12345",
        debitBase: "100000.00",
        creditBase: "0.00",
      },
    ]);

    expect(match?.journalLineId).toBe("jl-1");
  });
});
