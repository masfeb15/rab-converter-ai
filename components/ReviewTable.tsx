"use client";
import { useMemo, useState } from "react";
import type { Level, RabDoc, RabRow, RowKind, Validation } from "@/lib/types";
import { fmtRp } from "@/lib/format";
import { NumInput } from "./NumInput";
import { newId } from "@/lib/normalize";
import { mult } from "@/lib/scopes";

const BAR: Record<Level, string> = { ok: "border-l-emerald-500", warn: "border-l-amber-400", error: "border-l-red-500" };
const DOT: Record<Level, string> = { ok: "bg-emerald-500", warn: "bg-amber-400", error: "bg-red-500" };
const KIND_LABEL: Record<RowKind, string> = { section: "Bagian", group: "Grup", heading: "Judul", item: "Item", note: "Catatan" };

export function ReviewTable({ doc, v, onChange, onSnap, onShowPage }: {
  doc: RabDoc; v: Validation; onChange: (rows: RabRow[]) => void; onSnap: () => void; onShowPage: (p: number) => void;
}) {
  const [q, setQ] = useState("");
  const [only, setOnly] = useState<"all" | "problem">("all");

  const patch = (id: string, p: Partial<RabRow>) =>
    onChange(doc.rows.map((r) => (r.id === id ? { ...r, ...p, edited: true } : r)));
  const remove = (id: string) => { onSnap(); onChange(doc.rows.filter((r) => r.id !== id)); };
  const addAfter = (id: string | null, kind: RowKind) => {
    onSnap();
    const idx = id ? doc.rows.findIndex((r) => r.id === id) : doc.rows.length - 1;
    const base = doc.rows[idx];
    const row: RabRow = {
      id: newId(), kind, no: "", desc: "", vol: null, unit: "", price: null, total: null, printedTotal: null,
      page: base?.page ?? 1, srcLine: 0, confidence: 1, unreadable: [], edited: true,
      raw: { no: null, desc: null, vol: null, unit: null, price: null, total: null },
    };
    const next = [...doc.rows]; next.splice(idx + 1, 0, row); onChange(next);
  };

  const shown = useMemo(() => {
    const t = q.trim().toLowerCase();
    return doc.rows.filter((r) => {
      if (only === "problem" && (v.byRow[r.id]?.level ?? "ok") === "ok") return false;
      return !t || r.desc.toLowerCase().includes(t) || r.no.toLowerCase().includes(t);
    });
  }, [doc.rows, q, only, v]);

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Cari pekerjaan…" aria-label="Cari pekerjaan"
          className="min-h-[44px] flex-1 rounded-lg border border-slate-300 bg-white px-3 text-sm md:max-w-xs" />
        <div className="flex rounded-lg border border-slate-300 bg-white p-0.5 text-sm">
          {(["all", "problem"] as const).map((k) => (
            <button key={k} onClick={() => setOnly(k)} className={`min-h-[40px] rounded-md px-3 font-medium ${only === k ? "bg-navy-900 text-white" : "text-slate-600"}`}>
              {k === "all" ? "Semua baris" : "Perlu diperiksa"}
            </button>
          ))}
        </div>
        <button className="btn btn-ghost" onClick={() => addAfter(null, "item")}>Tambah baris</button>
        <button className="btn btn-ghost" onClick={() => addAfter(null, "group")}>Tambah grup</button>
      </div>

      <div className="hidden rounded-t-lg bg-navy-900 px-2 py-2 text-xs font-semibold text-white md:grid md:grid-cols-[56px_1fr_90px_70px_130px_150px_72px] md:gap-1">
        <span>No</span><span>Jenis pekerjaan</span><span className="text-right">Volume</span><span>Satuan</span>
        <span className="text-right">Harga satuan</span><span className="text-right">Total</span><span />
      </div>

      <ul className="divide-y divide-slate-200 overflow-hidden rounded-lg bg-white shadow-sm md:rounded-t-none">
        {shown.map((r) => {
          const c = v.byRow[r.id] ?? { level: "ok" as Level, issues: [] };
          const isItem = r.kind === "item";
          const struct = r.kind === "section" || r.kind === "group";
          const computed = r.vol != null && r.price != null ? r.vol * r.price : null;
          const mismatch = isItem && computed != null && r.total != null && Math.abs(computed - r.total) >= 0.5;
          return (
            <li key={r.id} className={`border-l-4 px-2 py-2 ${isItem ? BAR[c.level] : struct ? "border-l-navy-700" : "border-l-transparent"} ${r.kind === "section" ? "bg-blue-100/70" : r.kind === "group" ? "bg-blue-50" : ""}`}>
              <div className="grid grid-cols-[56px_1fr] gap-1 md:grid-cols-[56px_1fr_90px_70px_130px_150px_72px]">
                <input aria-label="No" className="cell" value={r.no} onFocus={onSnap} onChange={(e) => patch(r.id, { no: e.target.value })} />
                <textarea aria-label="Uraian" rows={1} className={`cell resize-none ${struct || r.kind === "heading" ? "font-semibold" : ""} ${r.kind === "note" ? "italic text-slate-500" : ""}`}
                  value={r.desc} onFocus={onSnap} onChange={(e) => patch(r.id, { desc: e.target.value })} style={{ fieldSizing: "content" } as React.CSSProperties} />
                {isItem ? (
                  <div className="col-span-2 grid grid-cols-2 gap-1 md:contents">
                    <label className="text-[11px] text-slate-500 md:hidden">Volume<NumInput label="Volume" value={r.vol} onFocus={onSnap} onCommit={(n) => patch(r.id, { vol: n })} /></label>
                    <label className="text-[11px] text-slate-500 md:hidden">Satuan<input aria-label="Satuan" className="cell" value={r.unit} onFocus={onSnap} onChange={(e) => patch(r.id, { unit: e.target.value })} /></label>
                    <div className="hidden md:block"><NumInput label="Volume" value={r.vol} onFocus={onSnap} onCommit={(n) => patch(r.id, { vol: n })} /></div>
                    <input aria-label="Satuan" className="cell hidden md:block" value={r.unit} onFocus={onSnap} onChange={(e) => patch(r.id, { unit: e.target.value })} />
                    <label className="text-[11px] text-slate-500 md:[&>span]:hidden"><span className="md:hidden">Harga satuan</span><NumInput label="Harga satuan" value={r.price} onFocus={onSnap} onCommit={(n) => patch(r.id, { price: n })} /></label>
                    <label className="text-[11px] text-slate-500 md:[&>span]:hidden"><span className="md:hidden">Total</span><NumInput label="Total" value={r.total} onFocus={onSnap} onCommit={(n) => patch(r.id, { total: n })} /></label>
                  </div>
                ) : struct ? (
                  <div className="col-span-2 flex items-center justify-end gap-2 text-sm font-semibold tabular-nums md:col-span-5">
                    <label className="flex items-center gap-1 text-xs font-normal text-slate-500">× pengali
                      <span className="w-16"><NumInput label="Pengali ruang" value={mult(r)} onFocus={onSnap} onCommit={(n) => patch(r.id, { multiplier: n && n >= 1 ? Math.round(n) : 1 })} /></span>
                    </label>
                    {r.printedTotal != null && <span className="text-xs font-normal text-slate-500">tercetak {fmtRp(r.printedTotal)}</span>}
                    <span>{fmtRp(v.sectionSums[r.id] ?? 0)}</span>
                  </div>
                ) : <div className="md:col-span-5" />}
                <div className="col-span-2 flex items-center justify-end gap-1 md:col-span-1 md:col-start-7 md:row-start-1 md:justify-end">
                  {(isItem || c.issues.length > 0) && <span className={`h-2.5 w-2.5 rounded-full ${DOT[c.level]}`} title={c.issues.map((i) => i.message).join("\n") || "Sesuai"} />}
                  <button className="rounded p-2 text-xs text-slate-500 hover:bg-slate-100" onClick={() => addAfter(r.id, "item")} aria-label="Tambah baris di bawah">+</button>
                  <button className="rounded p-2 text-xs text-slate-500 hover:bg-red-50 hover:text-red-600" onClick={() => remove(r.id)} aria-label="Hapus baris">×</button>
                </div>
              </div>
              {(c.issues.length > 0 || r.edited || r.page) && (
                <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 pl-14 text-xs">
                  <button onClick={() => onShowPage(r.page)} className="text-accent underline-offset-2 hover:underline">Hal {r.page}{r.srcLine ? `, baris ${r.srcLine}` : ""}</button>
                  {c.issues.map((i, k) => <span key={k} className={i.level === "error" ? "text-red-600" : "text-amber-700"}>{i.message}</span>)}
                  {mismatch && <button className="font-medium text-navy-700 underline" onClick={() => { onSnap(); patch(r.id, { total: computed }); }}>Pakai hitungan ({fmtRp(computed)})</button>}
                  {r.edited && r.raw.desc != null && (r.raw.vol !== r.vol || r.raw.price !== r.price || r.raw.total !== r.total || r.raw.desc !== r.desc || r.raw.unit !== r.unit) && (
                    <span className="text-slate-500">OCR asli: {[r.raw.vol, r.raw.unit, r.raw.price, r.raw.total].filter((x) => x != null).join(" · ") || "—"}</span>
                  )}
                </div>
              )}
            </li>
          );
        })}
        {!shown.length && <li className="p-8 text-center text-sm text-slate-500">{only === "problem" ? "Tidak ada baris yang perlu diperiksa." : "Tidak ada baris yang cocok."}</li>}
      </ul>
    </div>
  );
}
