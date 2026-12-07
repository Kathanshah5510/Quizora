import { describe, it, expect } from "vitest";
import writeExcelFile from "write-excel-file/node";
import { importFileToText, sheetsToText, ImportFileError, isXlsxFile } from "@/lib/utils/spreadsheet";

const XLSX_MIME = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

async function makeXlsx(sheets: { sheet: string; data: (string | number | null)[][] }[]): Promise<File> {
  const buffer = await writeExcelFile(sheets).toBuffer();
  return new File([new Uint8Array(buffer)], "questions.xlsx", { type: XLSX_MIME });
}

describe("importFileToText — real .xlsx files", () => {
  it("reads a workbook into tab-separated rows", async () => {
    const file = await makeXlsx([
      {
        sheet: "Quiz",
        data: [
          ["Question", "A", "B", "Answer"],
          ["What is 2+2?", "3", "4", "B"],
          ["Capital of France?", "Paris", "Rome", "A"],
        ],
      },
    ]);
    const text = await importFileToText(file);
    expect(text.split("\n")).toEqual([
      "Question\tA\tB\tAnswer",
      "What is 2+2?\t3\t4\tB",
      "Capital of France?\tParis\tRome\tA",
    ]);
  });

  it("keeps numbers and empty cells in place", async () => {
    const file = await makeXlsx([{ sheet: "S", data: [["x", null, 5]] }]);
    expect(await importFileToText(file)).toBe("x\t\t5");
  });

  it("includes every sheet, separated by a blank line", async () => {
    const file = await makeXlsx([
      { sheet: "One", data: [["q1", "a"]] },
      { sheet: "Two", data: [["q2", "b"]] },
    ]);
    expect(await importFileToText(file)).toBe("q1\ta\n\nq2\tb");
  });

  it("recognises a workbook by extension even if the browser sends no mime type", async () => {
    const buffer = await writeExcelFile([{ sheet: "S", data: [["hello"]] }]).toBuffer();
    const file = new File([new Uint8Array(buffer)], "Quiz.XLSX", { type: "" });
    expect(isXlsxFile(file)).toBe(true);
    expect(await importFileToText(file)).toBe("hello");
  });
});

describe("importFileToText — other inputs", () => {
  it("passes CSV and plain text through unchanged", async () => {
    const file = new File(["q,a\nOne,1"], "q.csv", { type: "text/csv" });
    expect(await importFileToText(file)).toBe("q,a\nOne,1");
  });

  it("gives an actionable message for legacy .xls files", async () => {
    const file = new File(["binary"], "old.xls", { type: "application/vnd.ms-excel" });
    await expect(importFileToText(file)).rejects.toThrow(/Save As/);
    await expect(importFileToText(file)).rejects.toBeInstanceOf(ImportFileError);
  });

  it("gives a clear error for a corrupt .xlsx instead of crashing", async () => {
    const file = new File(["this is not a zip file"], "broken.xlsx", { type: XLSX_MIME });
    await expect(importFileToText(file)).rejects.toThrow(/Couldn't read this Excel file/);
  });
});

describe("sheetsToText", () => {
  it("drops blank rows and flattens tabs and newlines inside cells", () => {
    const text = sheetsToText([
      { sheet: "S", data: [["a\tb", "line1\nline2"], [null, null], ["c", "d"]] },
    ]);
    expect(text).toBe("a b\tline1 line2\nc\td");
  });

  it("rejects spreadsheets over the row limit", () => {
    const data = Array.from({ length: 5001 }, (_, i) => [`q${i}`]);
    expect(() => sheetsToText([{ sheet: "S", data }])).toThrow(/limit is 5000/);
  });
});
