import type { AiPageResult, RabDoc, RabRow, RowKind } from "./types";

const KINDS: RowKind[] = ["section", "group", "heading", "item", "note"];
const num = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);
const str = (v: unknown): string | null => (typeof v === "string" && v.trim() ? v.trim() : null);
let seq = 0;
export const newId = () => `r${Date.now().toString(36)}${(seq++).toString(36)}`;

/** Ubah respons AI satu halaman menjadi baris terstruktur. Nilai asli disimpan di `raw`. */
export function normalizePage(res: AiPageResult, page: number): RabRow[] {
  return res.rows.map((r, i) => {
    const kind = KINDS.includes(r.kind as RowKind) ? (r.kind as RowKind) : "note";
    const raw = {
      no: str(r.no), desc: str(r.desc), vol: num(r.vol), unit: str(r.unit), price: num(r.price), total: num(r.total),
    };
    return {
      id: newId(), kind, no: raw.no ?? "", desc: raw.desc ?? "", vol: raw.vol, unit: raw.unit ?? "",
      price: raw.price, total: raw.total, printedTotal: num(r.printed_total), page, srcLine: i + 1,
      confidence: typeof r.confidence === "number" ? Math.min(1, Math.max(0, r.confidence)) : 0.5,
      unreadable: Array.isArray(r.unreadable) ? r.unreadable.filter((x) => typeof x === "string") : [],
      raw, edited: false,
    };
  });
}

export function lastContext(rows: RabRow[]) {
  const last = (k: RowKind) => [...rows].reverse().find((r) => r.kind === k);
  const s = last("section"), g = last("group");
  return { section: s ? `${s.no} ${s.desc}`.trim() : undefined, group: g ? `${g.no} ${g.desc}`.trim() : undefined };
}

export function emptyDoc(name: string, pages: number): RabDoc {
  return { id: newId(), name, pages, createdAt: new Date().toISOString(), rows: [], printed: { grandTotal: null, ppn: null, afterPpn: null }, pageNotes: [] };
}

export function mergePrinted(doc: RabDoc, res: AiPageResult) {
  const p = doc.printed;
  if (num(res.grand_total) != null) p.grandTotal = num(res.grand_total);
  if (num(res.ppn) != null) p.ppn = num(res.ppn);
  if (num(res.after_ppn) != null) p.afterPpn = num(res.after_ppn);
  if (str(res.notes)) doc.pageNotes.push(str(res.notes)!);
}
