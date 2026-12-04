export async function downloadReportWorkbook(fileName, headers, rows) {
  const XLSX = await import("xlsx");
  const workbook = XLSX.utils.book_new();
  const worksheet = XLSX.utils.aoa_to_sheet([
    headers,
    ...rows.map((row) =>
      row.map((value) =>
        typeof value === "string" ? { t: "s", v: value } : value,
      ),
    ),
  ]);

  XLSX.utils.book_append_sheet(workbook, worksheet, "Laporan Asesmen");
  XLSX.writeFile(workbook, fileName);
}
