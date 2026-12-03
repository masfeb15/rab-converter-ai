import type { Issue, Level, MultiplierSuggestion, RabDoc, RabRow, RowCheck, Validation } from "./types";
import { fmtRp } from "./format";
import { computeLayout, itemVal, mult } from "./scopes";

const worst = (a: Level, b: Level): Level => (a === "error" || b === "error" ? "error" : a === "warn" || b === "warn" ? "warn" : "ok");
const LOW_CONF = 0.75;
const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");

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
    if (hasAny && (r.vol == null || r.price == null || r.total == null)) add(r, "warn", "Ada kolom angka yang kosong");
    if (r.vol != null && r.price != null && r.total != null) {
      const comp = itemVal(r);
      const lv = diffLevel(comp, r.total);
      if (lv === "warn") add(r, "warn", `Selisih pembulatan: hitung ${fmtRp(comp)}, tertulis ${fmtRp(r.total)}`, comp);
      if (lv === "error") add(r, "error", `Vol × harga = ${fmtRp(comp)}, tertulis ${fmtRp(r.total)}`, comp);
    }
  }

  // Duplikat akibat tabel terpotong antarhalaman
  const items = rows.filter((r) => r.kind === "item");
  const sig = (r: RabRow) => `${r.desc.trim().toLowerCase()}|${r.vol}|${r.price}|${r.total}`;
  for (let i = 1; i < items.length; i++) {
    if (items[i].page === items[i - 1].page + 1 && sig(items[i]) === sig(items[i - 1]) && items[i].desc) {
      add(items[i], "warn", "Identik dengan baris terakhir halaman sebelumnya (kemungkinan duplikat)");
    }
  }

  // 2) Subtotal section/grup (dengan pengali) dan grand total
  const L = computeLayout(rows);
  const rowOf = new Map(rows.map((r) => [r.id, r]));
  for (const s of L.scopes) {
    const head = rowOf.get(s.id)!;
    if (head.printedTotal == null) continue;
    // Subtotal tercetak boleh per-ruang (sebelum pengali) atau total semua ruang (setelah pengali)
    const lvVal = diffLevel(L.value[s.id], head.printedTotal);
    const lvBase = mult(head) > 1 ? diffLevel(L.base[s.id], head.printedTotal) : "error";
    const lv: Level = lvVal === "ok" || lvBase === "ok" ? "ok" : lvVal === "warn" || lvBase === "warn" ? "warn" : "error";
    if (lv !== "ok") add(head, lv, `Jumlah item ${fmtRp(L.value[s.id])} ≠ subtotal tercetak ${fmtRp(head.printedTotal)}`, L.value[s.id]);
  }

  const grandComputed = L.grand;
  const grand: Issue[] = [];
  const suggestions: MultiplierSuggestion[] = [];
  const p = doc.printed;
  if (p.grandTotal != null) {
    const lv = diffLevel(grandComputed, p.grandTotal);
    if (lv !== "ok") {
      grand.push({ level: lv, message: `Jumlah seluruh item ${fmtRp(grandComputed)} ≠ total tercetak ${fmtRp(p.grandTotal)}` });
      // Saran pengali: selisih kelipatan bulat dari nilai satu bagian/grup (mis. 3 ruang identik, rincian dicetak sekali)
      const diff = p.grandTotal - grandComputed;
      const labels = rows.filter((r) => r.kind === "note" || r.kind === "heading").map((r) => norm(r.desc));
      for (const s of L.scopes) {
        if (!L.top.includes(s.id) || L.base[s.id] <= 0 || diff <= 0) continue;
        const k = diff / (L.base[s.id]);
        const kr = Math.round(k);
        if (kr < 1 || kr > 30 || Math.abs(k - kr) > 1e-6) continue;
        const head = rowOf.get(s.id)!;
        const m = mult(head) + kr;
        const fromText = labels.some((t) => t.includes(`${m}${norm(head.desc)}`));
        suggestions.push({ rowId: s.id, multiplier: m, fromText, title: `${head.no} ${head.desc}`.trim() });
      }
      suggestions.sort((a, b) => Number(b.fromText) - Number(a.fromText));
    }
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
  return { byRow, sectionSums: L.value, sectionBase: L.base, grandComputed, grand, suggestions, counts };
}

export const overallLevel = (v: Validation): Level =>
  v.counts.error || v.grand.some((g) => g.level === "error") || Object.values(v.byRow).some((c) => c.level === "error")
    ? "error"
    : v.counts.warn || v.grand.length || Object.values(v.byRow).some((c) => c.level === "warn")
      ? "warn"
      : "ok";
