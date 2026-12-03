// Uji logika validasi + Excel dengan data nyata dari RAB RSU Kaliwates (R. OK MAYOR) dan RS Qadr.
import { writeFileSync } from "node:fs";
import { validate } from "../lib/validate";
import { normalizePage, emptyDoc, mergePrinted } from "../lib/normalize";
import { parseNum } from "../lib/format";
import { buildWorkbook } from "../lib/excel";
import type { AiPageResult } from "../lib/types";

let fail = 0;
const eq = (a: unknown, b: unknown, m: string) => { const ok = JSON.stringify(a) === JSON.stringify(b); if (!ok) fail++; console.log(ok ? "OK  " : "FAIL", m, ok ? "" : `-> ${JSON.stringify(a)} != ${JSON.stringify(b)}`); };

eq([parseNum("1.616.000"), parseNum("95,4"), parseNum("95.4"), parseNum("1,600,000"), parseNum("-"), parseNum("12,00")], [1616000, 95.4, 95.4, 1600000, null, 12], "parseNum");

const it = (no: string, desc: string, vol: number | null, unit: string, price: number | null, total: number | null, extra = {}) =>
  ({ kind: "item", no, desc, vol, unit, price, total, confidence: 0.95, unreadable: [], ...extra });

// --- Kaliwates: R. OK MAYOR (sub-total tercetak 32.305.255) ---
const kaliwates: AiPageResult = { rows: [
  { kind: "section", no: "I", desc: "R. OK MAYOR", printed_total: 32305255 },
  { kind: "heading", no: "1", desc: "Wall point outlet" },
  it("-", "Outlet Oksigen (O2)", 2, "pcs", 1600000, 3200000), it("-", "Outlet N2O", 1, "pcs", 1600000, 1600000),
  it("-", "Outlet Medical Air", 1, "pcs", 1600000, 1600000), it("-", "Outlet Vakum", 1, "pcs", 1600000, 1600000),
  it("-", "Outlet CO2", 1, "pcs", 1600000, 1600000), it("-", "Outlet CA", 1, "pcs", 1600000, 1600000), it("-", "Outlet AGSS", 1, "pcs", 1600000, 1600000),
  it("2", "Pipa dia. 3/8\"", 95.4, "m'", 165000, 15741000), it("-", "Fittings", 1, "Ls", 842152, 842152),
  it("3", "Ball valve 3/8\"", 7, "bh", 287440, 2012080),
  it("4", "Zone Valve 6 Gas", 1, "Set", 0, 0), it("5", "Water Trap", 1, "Set", 0, 0), it("6", "Elektrikal & sensor", 1, "unit", 0, 0),
  it("7", "Support Consumable", 1, "Ls", 410023, 410023), it("8", "Testing & Commisioning", 1, "Ls", 500000, 500000),
], grand_total: null };
let doc = emptyDoc("Kaliwates (uji)", 1);
doc.rows = normalizePage(kaliwates, 1);
let v = validate(doc);
const sec = doc.rows[0];
eq(v.sectionSums[sec.id], 32305255, "Kaliwates: jumlah item R. OK MAYOR = 32.305.255");
eq(v.byRow[sec.id].level, "ok", "Kaliwates: subtotal cocok -> hijau");
eq(v.counts, { ok: 15, warn: 0, error: 0 }, "Kaliwates: semua item hijau");

// --- Qadr: pipa 12 m x 580.000 tercetak 7.000.000 (cetakan 7.000.000, salah baca/ salah hitung) ---
doc.rows[9].total = 15741001; // simulasi salah baca 1 rupiah
v = validate(doc);
eq(v.byRow[doc.rows[9].id].level, "warn", "selisih 1 rupiah -> kuning (pembulatan)");
doc.rows[9].total = 15471000; // salah baca digit
v = validate(doc);
eq(v.byRow[doc.rows[9].id].level, "error", "salah digit -> merah");
eq(v.byRow[sec.id].level, "ok", "subtotal tetap dihitung dari vol x harga");

// angka tidak terbaca -> kuning, tidak dikarang
doc.rows[10].total = null; doc.rows[10].unreadable = ["total"]; doc.rows[9].total = 15741000;
v = validate(doc);
eq(v.byRow[doc.rows[10].id].level, "warn", "angka tidak terbaca -> kuning");
eq(doc.rows[10].total, null, "angka tidak terbaca tidak diisi");

// --- Grand total + PPN (Kaliwates 181.096.820 / 19.920.650 / 201.017.470) ---
const d2 = emptyDoc("grand", 1);
d2.rows = normalizePage({ rows: [it("1", "x", 1, "ls", 181096820, 181096820)] }, 1);
mergePrinted(d2, { rows: [], grand_total: 181096820, ppn: 19920650, after_ppn: 201017470 });
eq(validate(d2).grand.length, 0, "Kaliwates: total/PPN 11%/setelah PPN konsisten");
mergePrinted(d2, { rows: [], after_ppn: 201017471 });
eq(validate(d2).grand.map((g) => g.level), ["warn"], "selisih 1 di total setelah PPN -> kuning");

// --- Hierarki Qadr: section II > group A > heading > item; sum group & section ---
const qadr: AiPageResult = { rows: [
  { kind: "section", no: "I", desc: "PEKERJAAN PERSIAPAN", printed_total: 5882000 }, it("", "Mob & Demob", 1, "lot", 5882000, 5882000),
  { kind: "section", no: "II", desc: "PEKERJAAN INSTALASI GAS MEDIS", printed_total: 14000 },
  { kind: "group", no: "A", desc: "Ruang Nuansa Lt. 1", printed_total: 14000 },
  { kind: "heading", no: "1", desc: "Instalasi Pemipaan" },
  it("", "Diameter 3/4\"", 12, "m", 500, 6000), it("", "Diameter 1/2\"", 16, "m", 500, 8000),
] };
const d3 = emptyDoc("qadr", 1); d3.rows = normalizePage(qadr, 1); const v3 = validate(d3);
eq([v3.sectionSums[d3.rows[0].id], v3.sectionSums[d3.rows[2].id], v3.sectionSums[d3.rows[3].id]], [5882000, 14000, 14000], "hierarki: section & group dijumlah benar");
eq(v3.byRow[d3.rows[2].id].level, "ok", "hierarki: subtotal section II cocok");

// --- Excel ---
(async () => {
  const wb = await buildWorkbook(doc, validate(doc));
  eq(wb.worksheets.map((w) => w.name), ["RAB DETAIL", "RINGKASAN", "HASIL OCR"], "Excel: 3 sheet");
  const buf = await wb.xlsx.writeBuffer();
  writeFileSync("/tmp/selftest.xlsx", Buffer.from(buf));
  console.log(fail ? `\n${fail} GAGAL` : "\nSemua uji lolos"); process.exit(fail ? 1 : 0);
})();
