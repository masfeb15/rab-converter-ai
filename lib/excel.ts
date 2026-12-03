import ExcelJS from "exceljs";
import type { RabDoc, RabRow, Validation } from "./types";
import { computeLayout, mult } from "./scopes";

const NAVY = "FF0F2557", SEC = "FFDBE4F5", GRP = "FFEEF3FB";
const RP = '"Rp" #,##0;[Red]-"Rp" #,##0;"-"';
const border: Partial<ExcelJS.Borders> = {
  top: { style: "thin", color: { argb: "FFB8C2D6" } }, bottom: { style: "thin", color: { argb: "FFB8C2D6" } },
  left: { style: "thin", color: { argb: "FFB8C2D6" } }, right: { style: "thin", color: { argb: "FFB8C2D6" } },
};
const LEVEL_FILL = { ok: "FFD1FAE5", warn: "FFFEF3C7", error: "FFFEE2E2" } as const;
const LEVEL_TEXT = { ok: "Sesuai", warn: "Periksa", error: "Tidak sesuai" } as const;

function header(row: ExcelJS.Row) {
  row.font = { bold: true, color: { argb: "FFFFFFFF" } };
  row.fill = { type: "pattern", pattern: "solid", fgColor: { argb: NAVY } };
  row.alignment = { vertical: "middle", horizontal: "center", wrapText: true };
  row.height = 24;
  row.eachCell((c) => (c.border = border));
}

export async function buildWorkbook(doc: RabDoc, v: Validation): Promise<ExcelJS.Workbook> {
  const wb = new ExcelJS.Workbook();
  wb.creator = "RAB Converter AI"; wb.created = new Date();

  // ===== 1. RAB DETAIL =====
  const ws = wb.addWorksheet("RAB DETAIL", { views: [{ state: "frozen", ySplit: 4 }] });
  ws.columns = [
    { key: "no", width: 7 }, { key: "desc", width: 58 }, { key: "vol", width: 11 }, { key: "unit", width: 9 },
    { key: "price", width: 18 }, { key: "total", width: 20 }, { key: "t", width: 8 },
  ];
  ws.mergeCells("A1:F1"); ws.getCell("A1").value = "RENCANA ANGGARAN BIAYA"; ws.getCell("A1").font = { bold: true, size: 14, color: { argb: NAVY } };
  ws.mergeCells("A2:F2"); ws.getCell("A2").value = doc.name; ws.getCell("A2").font = { italic: true, color: { argb: "FF475569" } };
  header(ws.getRow(4));
  ws.getRow(4).values = ["No", "Jenis Pekerjaan", "Volume", "Satuan", "Harga Satuan", "Total", "Tipe"];
  header(ws.getRow(4));

  // posisi baris Excel tiap row doc (dimulai baris 5)
  const first = 5, pos = new Map<string, number>();
  doc.rows.forEach((r, i) => pos.set(r.id, first + i));
  const last = first + doc.rows.length - 1;
  const rowsIdx = doc.rows.map((r, i) => ({ r, i }));
  const L = computeLayout(doc.rows);
  const scopeOf = new Map(L.scopes.map((x) => [x.id, x]));
  const xrow = (i: number) => first + i;
  const runSum = (run: [number, number]) => `SUMIF(G${xrow(run[0])}:G${xrow(run[1])},"item",F${xrow(run[0])}:F${xrow(run[1])})`;
  const sectionRowsOfDoc: RabRow[] = L.top.map((id) => doc.rows.find((x) => x.id === id)!);

  for (const { r, i } of rowsIdx) {
    const xr = pos.get(r.id)!;
    const row = ws.getRow(xr);
    row.getCell(1).value = r.no; row.getCell(2).value = r.desc; row.getCell(7).value = r.kind === "item" ? "item" : r.kind === "group" ? "grup" : r.kind === "section" ? "bagian" : "";
    if (r.kind === "item") {
      row.getCell(3).value = r.vol; row.getCell(4).value = r.unit; row.getCell(5).value = r.price;
      // Formula aktif bila vol & harga ada; selain itu pertahankan total sumber.
      row.getCell(6).value = r.vol != null && r.price != null ? { formula: `C${xr}*E${xr}`, result: Math.round(r.vol * r.price * 100) / 100 } : r.total;
    } else if (r.kind === "group" || r.kind === "section") {
      const sc = scopeOf.get(r.id)!;
      const parts = [...(sc.run ? [runSum(sc.run)] : []), ...sc.children.map((cid) => `F${xrow(doc.rows.findIndex((x) => x.id === cid))}`)];
      const sum = parts.length ? parts.join("+") : "0";
      const m = mult(r);
      if (m > 1) { row.getCell(3).value = m; row.getCell(4).value = "ruang"; }
      row.getCell(6).value = { formula: m > 1 ? `(${sum})*C${xr}` : sum, result: v.sectionSums[r.id] ?? 0 };
      row.font = { bold: true };
      row.eachCell({ includeEmpty: true }, (c, col) => { if (col <= 6) c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: r.kind === "section" ? SEC : GRP } }; });
    } else if (r.kind === "heading") row.font = { bold: true, color: { argb: "FF334155" } };
    else row.font = { italic: true, color: { argb: "FF64748B" } };
    row.getCell(3).numFmt = "#,##0.00"; row.getCell(5).numFmt = RP; row.getCell(6).numFmt = RP;
    row.getCell(2).alignment = { wrapText: true, vertical: "top", indent: r.kind === "item" ? 2 : r.kind === "group" ? 1 : 0 };
    row.getCell(7).font = { size: 8, color: { argb: "FF94A3B8" } };
    for (let c = 1; c <= 6; c++) row.getCell(c).border = border;
  }

  const tr = last + 2;
  const put = (rowN: number, label: string, formula: string, result: number, bold = false) => {
    ws.mergeCells(`A${rowN}:E${rowN}`);
    ws.getCell(`A${rowN}`).value = label; ws.getCell(`A${rowN}`).alignment = { horizontal: "right" };
    ws.getCell(`F${rowN}`).value = { formula, result }; ws.getCell(`F${rowN}`).numFmt = RP;
    ws.getRow(rowN).font = { bold }; for (let c = 1; c <= 6; c++) ws.getRow(rowN).getCell(c).border = border;
  };
  const grandParts = [...L.top.map((id) => `F${xrow(doc.rows.findIndex((x) => x.id === id))}`), ...(L.orphanRun ? [runSum(L.orphanRun)] : [])];
  put(tr, "TOTAL SEBELUM PPN", grandParts.length ? grandParts.join("+") : "0", v.grandComputed, true);
  put(tr + 1, "PPN 11%", `ROUND(F${tr}*0.11,0)`, Math.round(v.grandComputed * 0.11));
  put(tr + 2, "TOTAL SETELAH PPN", `F${tr}+F${tr + 1}`, v.grandComputed + Math.round(v.grandComputed * 0.11), true);
  ws.getColumn("G").hidden = false;
  ws.pageSetup = { paperSize: 9, orientation: "portrait", fitToPage: true, fitToWidth: 1, fitToHeight: 0, printTitlesRow: "4:4" };
  ws.pageSetup.printArea = `A1:F${tr + 2}`;
  ws.headerFooter.oddFooter = "&L&D&CHalaman &P / &N&R" + doc.name.replace(/&/g, "");

  // ===== 2. RINGKASAN =====
  const sm = wb.addWorksheet("RINGKASAN", { views: [{ state: "frozen", ySplit: 3 }] });
  sm.columns = [{ width: 8 }, { width: 60 }, { width: 22 }];
  sm.mergeCells("A1:C1"); sm.getCell("A1").value = "REKAPITULASI NILAI PEKERJAAN"; sm.getCell("A1").font = { bold: true, size: 14, color: { argb: NAVY } };
  sm.getRow(3).values = ["No", "Kelompok Pekerjaan", "Nilai"]; header(sm.getRow(3));
  let rr = 4;
  for (const s of sectionRowsOfDoc) {
    sm.getRow(rr).values = [s.no, mult(s) > 1 ? `${s.desc} (× ${mult(s)} ruang)` : s.desc, { formula: `'RAB DETAIL'!F${pos.get(s.id)}`, result: v.sectionSums[s.id] ?? 0 }];
    sm.getCell(`C${rr}`).numFmt = RP; for (let c = 1; c <= 3; c++) sm.getRow(rr).getCell(c).border = border; rr++;
  }
  if (!sectionRowsOfDoc.length) { sm.getRow(rr).values = ["", "Seluruh pekerjaan", { formula: `'RAB DETAIL'!F${tr}`, result: v.grandComputed }]; sm.getCell(`C${rr}`).numFmt = RP; rr++; }
  const sline = (label: string, f: string, res: number, bold = false) => {
    sm.mergeCells(`A${rr}:B${rr}`); sm.getCell(`A${rr}`).value = label; sm.getCell(`A${rr}`).alignment = { horizontal: "right" };
    sm.getCell(`C${rr}`).value = { formula: f, result: res }; sm.getCell(`C${rr}`).numFmt = RP; sm.getRow(rr).font = { bold };
    for (let c = 1; c <= 3; c++) sm.getRow(rr).getCell(c).border = border; rr++;
  };
  sline("TOTAL SEBELUM PPN", `'RAB DETAIL'!F${tr}`, v.grandComputed, true);
  sline("PPN 11%", `ROUND(C${rr - 1}*0.11,0)`, Math.round(v.grandComputed * 0.11));
  sline("TOTAL SETELAH PPN", `C${rr - 2}+C${rr - 1}`, v.grandComputed + Math.round(v.grandComputed * 0.11), true);
  sm.pageSetup = { paperSize: 9, fitToPage: true, fitToWidth: 1, fitToHeight: 0 };

  // ===== 3. HASIL OCR =====
  const oc = wb.addWorksheet("HASIL OCR", { views: [{ state: "frozen", ySplit: 1 }] });
  oc.columns = [
    { header: "Hal", width: 6 }, { header: "Baris", width: 7 }, { header: "Jenis", width: 10 }, { header: "No (OCR)", width: 10 },
    { header: "Uraian (OCR)", width: 50 }, { header: "Vol (OCR)", width: 12 }, { header: "Sat (OCR)", width: 9 },
    { header: "Harga (OCR)", width: 16 }, { header: "Total (OCR)", width: 18 }, { header: "Keyakinan", width: 11 },
    { header: "Diedit?", width: 9 }, { header: "Status", width: 13 }, { header: "Catatan validasi", width: 70 },
  ];
  header(oc.getRow(1));
  for (const r of doc.rows) {
    const c = v.byRow[r.id] ?? { level: "ok" as const, issues: [] };
    const row = oc.addRow([r.page, r.srcLine, r.kind, r.raw.no, r.raw.desc, r.raw.vol, r.raw.unit, r.raw.price, r.raw.total,
      r.kind === "item" ? r.confidence : null, r.edited ? "ya" : "", r.kind === "item" || c.issues.length ? LEVEL_TEXT[c.level] : "",
      c.issues.map((x) => x.message).join("; ")]);
    row.getCell(8).numFmt = RP; row.getCell(9).numFmt = RP; row.getCell(10).numFmt = "0%";
    if (r.kind === "item" || c.issues.length) row.getCell(12).fill = { type: "pattern", pattern: "solid", fgColor: { argb: LEVEL_FILL[c.level] } };
    row.getCell(13).alignment = { wrapText: true };
  }
  if (v.grand.length) {
    oc.addRow([]);
    for (const g of v.grand) oc.addRow(["", "", "TOTAL", "", "", "", "", "", "", "", "", LEVEL_TEXT[g.level], g.message]);
  }
  oc.autoFilter = { from: "A1", to: "M1" };
  return wb;
}

export async function workbookBuffer(doc: RabDoc, v: Validation): Promise<ArrayBuffer> {
  const wb = await buildWorkbook(doc, v);
  const buf = await wb.xlsx.writeBuffer();
  return buf as ArrayBuffer;
}
