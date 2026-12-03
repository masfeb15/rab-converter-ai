import type { Issue, Level, RabDoc, RabRow, RowCheck, Validation } from "./types";
import { fmtRp } from "./format";

const worst = (a: Level, b: Level): Level => (a === "error" || b === "error" ? "error" : a === "warn" || b === "warn" ? "warn" : "ok");
const LOW_CONF = 0.75;

/** Selisih hitung: 0 = persis, <=pembulatan = warn, lebih = error. */
export function diffLevel(computed: number, printed: number): Level {
  const d = Math.abs(computed - printed);
  if (d < 0.5) return "ok";
  if (d <= Math.max(1, Math.abs(printed) * 0.0005)) return "warn";
  return "error";
}

export function validate(doc: RabDoc): Validation {
  const rows = doc.rows;
  const byRow: Record<string, RowCheck> = {};
  const sectionSums: Record<string, number> = {};
  const add = (r: RabRow, level: Level, message: string, computed?: number) => {
    const c = (byRow[r.id] ||= { level: "ok", issues: [] });
    c.issues.push({ level, message });
    c.level = worst(c.level, level);
    if (computed !== undefined) c.computed = computed;
  };

  // 1) Cek tiap item
  for (const r of rows) {
    byRow[r.id] ||= { level: "ok", issues: [] };
    if (r.kind !== "item") continue;
    const hasAny = r.vol != null || r.price != null || r.total != null;
    if (r.unreadable.length) add(r, "warn", `Tidak terbaca: ${r.unreadable.join(", ")}`);
    if (r.confidence < LOW_CONF) add(r, "warn", `Keyakinan baca rendah (${Math.round(r.confidence * 100)}%)`);
    if (hasAny && (r.vol == null || r.price == null || r.total == null)) {
      // Harga 0 / "-" pada dokumen kadang tertulis kosong; tetap minta pemeriksaan
      add(r, "warn", "Ada kolom angka yang kosong");
    }
    if (r.vol != null && r.price != null && r.total != null) {
      const comp = r.vol * r.price;
      const lv = diffLevel(comp, r.total);
      if (lv === "warn") add(r, "warn", `Selisih pembulatan: hitung ${fmtRp(comp)}, tertulis ${fmtRp(r.total)}`, comp);
      if (lv === "error") add(r, "error", `Vol × harga = ${fmtRp(comp)}, tertulis ${fmtRp(r.total)}`, comp);
    }
  }

  // Duplikat akibat tabel terpotong antarhalaman: baris pertama halaman n identik dengan baris terakhir halaman n-1
  const items = rows.filter((r) => r.kind === "item");
  const sig = (r: RabRow) => `${r.desc.trim().toLowerCase()}|${r.vol}|${r.price}|${r.total}`;
  for (let i = 1; i < items.length; i++) {
    if (items[i].page === items[i - 1].page + 1 && sig(items[i]) === sig(items[i - 1]) && items[i].desc) {
      add(items[i], "warn", "Identik dengan baris terakhir halaman sebelumnya (kemungkinan duplikat)");
    }
  }

  // 2) Subtotal section/group = jumlah item di bawahnya
  const itemTotal = (r: RabRow) => (r.vol != null && r.price != null ? r.vol * r.price : r.total ?? 0);
  const closeScope = (kind: "section" | "group", startIdx: number, endIdx: number) => {
    const head = rows[startIdx];
    let sum = 0;
    for (let i = startIdx + 1; i < endIdx; i++) if (rows[i].kind === "item") sum += itemTotal(rows[i]);
    sectionSums[head.id] = sum;
    if (head.printedTotal != null) {
      const lv = diffLevel(sum, head.printedTotal);
      if (lv !== "ok") add(head, lv, `Jumlah item ${fmtRp(sum)} ≠ subtotal tercetak ${fmtRp(head.printedTotal)}`, sum);
    }
    return sum;
  };
  const bounds = (kinds: string[]) => rows.map((r, i) => (kinds.includes(r.kind) ? i : -1)).filter((i) => i >= 0);
  for (const kind of ["section", "group"] as const) {
    const idx = bounds(kind === "section" ? ["section"] : ["section", "group"]);
    const own = rows.map((r, i) => (r.kind === kind ? i : -1)).filter((i) => i >= 0);
    for (const s of own) {
      const next = idx.find((i) => i > s) ?? rows.length;
      closeScope(kind, s, next);
    }
  }
  // 3) Grand total
  const grandComputed = rows.filter((r) => r.kind === "item").reduce((a, r) => a + itemTotal(r), 0);
  const grand: Issue[] = [];
  const p = doc.printed;
  if (p.grandTotal != null) {
    const lv = diffLevel(grandComputed, p.grandTotal);
    if (lv !== "ok") grand.push({ level: lv, message: `Jumlah seluruh item ${fmtRp(grandComputed)} ≠ total tercetak ${fmtRp(p.grandTotal)}` });
  }
  if (p.grandTotal != null && p.ppn != null) {
    const lv = diffLevel(p.grandTotal * 0.11, p.ppn);
    if (lv !== "ok") grand.push({ level: lv, message: `PPN 11% dari total = ${fmtRp(p.grandTotal * 0.11)}, tercetak ${fmtRp(p.ppn)}` });
  }
  if (p.grandTotal != null && p.ppn != null && p.afterPpn != null) {
    const lv = diffLevel(p.grandTotal + p.ppn, p.afterPpn);
    if (lv !== "ok") grand.push({ level: lv, message: `Total + PPN = ${fmtRp(p.grandTotal + p.ppn)}, tercetak ${fmtRp(p.afterPpn)}` });
  }

  const counts = { ok: 0, warn: 0, error: 0 };
  for (const r of rows) if (r.kind === "item") counts[byRow[r.id].level]++;
  return { byRow, sectionSums, grandComputed, grand, counts };
}

export const overallLevel = (v: Validation): Level =>
  v.counts.error || v.grand.some((g) => g.level === "error") || Object.values(v.byRow).some((c) => c.level === "error")
    ? "error"
    : v.counts.warn || v.grand.length || Object.values(v.byRow).some((c) => c.level === "warn")
      ? "warn"
      : "ok";
