import readExcelFile from "read-excel-file/node";

/** Raised for problems the admin can fix themselves (wrong format, unreadable file). */
export class ImportFileError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ImportFileError";
  }
}

const XLSX_MIME = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
const MAX_ROWS = 5000;

type SheetData = unknown[][];
interface Sheet {
  sheet: string;
  data: SheetData;
}

function cellToText(value: unknown): string {
  if (value === null || value === undefined) return "";
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  // Tabs and newlines inside a cell would break the row structure.
  return String(value).replace(/[\t\r\n]+/g, " ").trim();
}

/** Flattens workbook sheets into tab-separated text, one row per line. */
export function sheetsToText(sheets: Sheet[]): string {
  const total = sheets.reduce((sum, s) => sum + s.data.length, 0);
  if (total > MAX_ROWS) {
    throw new ImportFileError(
      `This spreadsheet has ${total} rows; the limit is ${MAX_ROWS}. Split it into smaller files.`
    );
  }

  const blocks = sheets
    .map((s) => {
      const rows = s.data
        .map((row) => row.map(cellToText).join("\t"))
        .filter((line) => line.replace(/\t/g, "").length > 0);
      return rows.join("\n");
    })
    .filter((block) => block.length > 0);

  return blocks.join("\n\n");
}

export function isXlsxFile(file: { name: string; type: string }): boolean {
  return file.name.toLowerCase().endsWith(".xlsx") || file.type === XLSX_MIME;
}

/**
 * Reads an uploaded question file as text for AI extraction. Excel workbooks
 * are converted to tab-separated rows; everything else is read as plain text.
 */
export async function importFileToText(file: File): Promise<string> {
  const name = file.name.toLowerCase();

  if (name.endsWith(".xls")) {
    throw new ImportFileError(
      "Old Excel files (.xls) aren't supported. In Excel choose Save As > Excel Workbook (.xlsx) or CSV, then upload that file."
    );
  }

  if (isXlsxFile(file)) {
    let sheets: Sheet[];
    try {
      sheets = (await readExcelFile(Buffer.from(await file.arrayBuffer()))) as Sheet[];
    } catch {
      throw new ImportFileError(
        "Couldn't read this Excel file. Make sure it's a valid .xlsx workbook, or save it as CSV and upload that instead."
      );
    }
    return sheetsToText(sheets);
  }

  return file.text();
}
