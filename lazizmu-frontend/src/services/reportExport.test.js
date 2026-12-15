import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { basename, join } from "node:path";
import test from "node:test";
import { downloadReportWorkbook } from "./reportExport.js";

const reports = [
  {
    role: "SDA",
    fileName: "Laporan_Rekapitulasi_Asesmen_2025-01-02.xlsx",
    headers: [
      "ID Asesmen",
      "ID Karyawan",
      "Nama Amil",
      "Jenis Asesmen",
      "Skor",
      "Kehadiran",
      "Review Kadiv",
      "Approval Manager",
      "Hasil Akhir",
      "Status",
    ],
    row: [
      "ASM-SDA-1",
      "EMP-1",
      "Test Amil",
      "Rekrutmen",
      "83 83%",
      "96%",
      "APPROVE",
      "APPROVE",
      "LULUS",
      "SELESAI",
    ],
  },
  {
    role: "Kadiv",
    fileName: "Laporan_Rekapitulasi_Asesmen_Kadiv.xlsx",
    headers: [
      "ID",
      "Nama Amil",
      "Unique ID",
      "Jenis Asesmen",
      "Nilai Skor",
      "Kehadiran",
      "Review Kadiv",
      "Approval Manager",
      "Hasil Akhir",
      "Status",
    ],
    row: [
      "ASM-KADIV-1",
      "Test Amil",
      "EMP-1",
      "Promosi Kadiv",
      88.5,
      "98%",
      "APPROVE",
      "APPROVE",
      "DISETUJUI",
      "SELESAI",
    ],
    numericColumn: "E2",
  },
  {
    role: "Manager",
    fileName: "Laporan_Rekapitulasi_Asesmen_Lazismu.xlsx",
    headers: [
      "ID",
      "Nama Amil",
      "Unique ID",
      "Jenis Asesmen",
      "Nilai Skor",
      "Kehadiran",
      "Review Kadiv",
      "Approval Manager",
      "Hasil Akhir",
      "Status",
    ],
    row: [
      "ASM-MANAGER-1",
      "Test Amil",
      "EMP-1",
      "Promosi Kadiv",
      "88 88%",
      "98%",
      "APPROVE",
      "APPROVE",
      "DISETUJUI",
      "SELESAI",
    ],
  },
];

test("exports valid workbooks with each role's current report layout", async () => {
  const XLSXModule = await import("xlsx");
  XLSXModule.set_fs(await import("node:fs"));
  const XLSX = createRequire(import.meta.url)("xlsx");
  const directory = mkdtempSync(join(tmpdir(), "lazismu-report-export-"));

  try {
    for (const report of reports) {
      const filePath = join(directory, report.fileName);
      await downloadReportWorkbook(filePath, report.headers, [report.row]);

      const workbookBytes = readFileSync(filePath);
      assert.equal(workbookBytes.subarray(0, 2).toString(), "PK", `${report.role} XLSX signature`);

      const workbook = XLSX.readFile(filePath);
      assert.deepEqual(workbook.SheetNames, ["Laporan Asesmen"], `${report.role} worksheet name`);
      assert.equal(basename(filePath), report.fileName);

      const worksheet = workbook.Sheets["Laporan Asesmen"];
      assert.deepEqual(
        XLSX.utils.sheet_to_json(worksheet, { header: 1, raw: true }),
        [report.headers, report.row],
        `${report.role} headers and values`,
      );
      assert.equal(worksheet.A1.t, "s", `${report.role} header is text`);
      assert.equal(worksheet.A2.t, "s", `${report.role} identifier is text`);
      if (report.numericColumn) {
        assert.equal(worksheet[report.numericColumn].t, "n", `${report.role} score is numeric`);
      }
    }
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});
