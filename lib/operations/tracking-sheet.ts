import type { Workbook } from 'exceljs';

export function addTrackingSheet(workbook: Workbook, name: string, headers: string[], rows: (string | number | undefined)[][]) {
  const page = workbook.addWorksheet(name, { views: [{ state: 'frozen', ySplit: 1 }] });
  page.columns = headers.map(header => ({ header, width: Math.max(15, header.length + 3) }));
  page.addRows(rows);
  const heading = page.getRow(1);
  heading.font = { bold: true, color: { argb: 'FFFFFFFF' } };
  heading.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF215E41' } };
  page.autoFilter = { from: { row: 1, column: 1 }, to: { row: rows.length + 1, column: headers.length } };
  page.columns.forEach(column => {
    let width = column.width ?? 15;
    column.eachCell?.(cell => { width = Math.max(width, Math.min(52, String(cell.value ?? '').length + 2)); });
    column.width = width;
    column.alignment = { vertical: 'top', wrapText: true };
  });
}
