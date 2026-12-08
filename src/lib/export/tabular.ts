import ExcelJS from "exceljs";

export interface ExportColumn {
  key: string;
  header: string;
  width?: number;
}

export function buildCsvBuffer(
  columns: ExportColumn[],
  rows: Record<string, string | number | null | undefined>[]
): Buffer {
  const escape = (val: string | number | null | undefined): string => {
    const s = String(val ?? "");
    if (s.includes(",") || s.includes('"') || s.includes("\n")) {
      return `"${s.replace(/"/g, '""')}"`;
    }
    return s;
  };

  const headerLine = columns.map((c) => escape(c.header)).join(",");
  const dataLines = rows.map((row) => columns.map((c) => escape(row[c.key])).join(","));
  return Buffer.from([headerLine, ...dataLines].join("\n"), "utf-8");
}

export async function buildExcelBuffer(
  sheetName: string,
  columns: ExportColumn[],
  rows: Record<string, string | number | null | undefined>[]
): Promise<Buffer> {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "NAGATERRA BOOKS";
  workbook.created = new Date();

  const sheet = workbook.addWorksheet(sheetName.slice(0, 31));
  sheet.columns = columns.map((c) => ({
    header: c.header,
    key: c.key,
    width: c.width ?? 20,
  }));

  const headerRow = sheet.getRow(1);
  headerRow.font = { bold: true, color: { argb: "FFFFFFFF" } };
  headerRow.fill = {
    type: "pattern",
    pattern: "solid",
    fgColor: { argb: "FF173D32" },
  };

  for (const row of rows) {
    sheet.addRow(row);
  }

  const arrayBuffer = await workbook.xlsx.writeBuffer();
  return Buffer.from(arrayBuffer);
}
