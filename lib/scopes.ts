import type { RabRow } from "./types";

export const mult = (r: RabRow) => (r.multiplier && r.multiplier > 0 ? r.multiplier : 1);
const r2 = (n: number) => Math.round(n * 100) / 100;
export const itemVal = (r: RabRow) => (r.vol != null && r.price != null ? r2(r.vol * r.price) : r.total ?? 0);

export interface Scope {
  id: string; idx: number; kind: "section" | "group";
  run: [number, number] | null; // rentang indeks baris item langsung (inklusif)
  children: string[];           // id group di dalam section
}
export interface Layout {
  scopes: Scope[];
  top: string[];                       // scope tingkat atas (section + group yatim)
  orphanRun: [number, number] | null;  // item di luar semua section/group
  base: Record<string, number>;        // jumlah sebelum pengali
  value: Record<string, number>;       // base x pengali
  grand: number;
}

/**
 * Struktur nilai RAB: item berada di group terakhir sebelumnya (dalam section yang sama),
 * group berada di section terakhir sebelumnya. Nilai scope = pengali x (item langsung + nilai group anak).
 */
export function computeLayout(rows: RabRow[]): Layout {
  const n = rows.length;
  const idxs = (k: string) => rows.map((r, i) => (r.kind === k ? i : -1)).filter((i) => i >= 0);
  const secs = idxs("section"), grps = idxs("group");
  const nextIdx = (i: number, list: number[]) => list.find((x) => x > i) ?? n;
  const scopes: Scope[] = [];

  for (const s of secs) {
    const e = nextIdx(s, secs);
    const kids = grps.filter((g) => g > s && g < e);
    const firstKid = kids.length ? kids[0] : e;
    scopes.push({ id: rows[s].id, idx: s, kind: "section", run: firstKid - 1 >= s + 1 ? [s + 1, firstKid - 1] : null, children: kids.map((g) => rows[g].id) });
  }
  for (const g of grps) {
    const e = Math.min(nextIdx(g, grps), nextIdx(g, secs));
    scopes.push({ id: rows[g].id, idx: g, kind: "group", run: e - 1 >= g + 1 ? [g + 1, e - 1] : null, children: [] });
  }
  const firstSec = secs.length ? secs[0] : n;
  const orphanGroups = grps.filter((g) => g < firstSec).map((g) => rows[g].id);
  const firstBoundary = Math.min(secs[0] ?? n, grps[0] ?? n);
  const orphanRun: [number, number] | null = firstBoundary - 1 >= 0 ? [0, firstBoundary - 1] : null;

  const sumRun = (run: [number, number] | null) => {
    let t = 0;
    if (run) for (let i = run[0]; i <= run[1]; i++) if (rows[i].kind === "item") t += itemVal(rows[i]);
    return t;
  };
  const byId = new Map(scopes.map((s) => [s.id, s]));
  const rowOf = new Map(rows.map((r) => [r.id, r]));
  const base: Record<string, number> = {}, value: Record<string, number> = {};
  const calc = (s: Scope) => {
    base[s.id] = r2(sumRun(s.run) + s.children.reduce((a, c) => a + value[c], 0));
    value[s.id] = r2(base[s.id] * mult(rowOf.get(s.id)!));
  };
  scopes.filter((s) => s.kind === "group").forEach(calc);
  scopes.filter((s) => s.kind === "section").forEach(calc);

  const top = [...secs.map((i) => rows[i].id), ...orphanGroups];
  const grand = r2(top.reduce((a, id) => a + value[id], 0) + sumRun(orphanRun));
  void byId;
  return { scopes, top, orphanRun, base, value, grand };
}
