"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { AiPageResult, RabDoc, RabRow } from "@/lib/types";
import { validate, overallLevel } from "@/lib/validate";
import { emptyDoc, lastContext, mergePrinted, normalizePage } from "@/lib/normalize";
import { imageFileToPage, pdfToPages, type SourcePage } from "@/lib/pdf";
import { workbookBuffer } from "@/lib/excel";
import { loadDocs, saveDocs } from "@/lib/store";
import { fmtRp } from "@/lib/format";
import { ReviewTable } from "@/components/ReviewTable";

const MAX_MB = 25;
const OK_TYPES = ["application/pdf", "image/jpeg", "image/png"];
type Progress = { label: string; done: number; total: number } | null;

export default function Home() {
  const [docs, setDocs] = useState<RabDoc[]>([]);
  const [current, setCurrent] = useState<RabDoc | null>(null);
  const [past, setPast] = useState<RabRow[][]>([]);
  const [future, setFuture] = useState<RabRow[][]>([]);
  const [progress, setProgress] = useState<Progress>(null);
  const [error, setError] = useState("");
  const [hint, setHint] = useState("");
  const [previews, setPreviews] = useState<Record<string, string[]>>({});
  const [viewPage, setViewPage] = useState<number | null>(null);
  const [drag, setDrag] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const camRef = useRef<HTMLInputElement>(null);

  useEffect(() => setDocs(loadDocs()), []);
  const persist = useCallback((d: RabDoc) => {
    setDocs((prev) => { const next = [d, ...prev.filter((x) => x.id !== d.id)]; saveDocs(next); return next; });
  }, []);

  const v = useMemo(() => (current ? validate(current) : null), [current]);

  // ---------- pemrosesan ----------
  async function extractDoc(name: string, pages: SourcePage[]): Promise<RabDoc> {
    const doc = emptyDoc(name, pages.length);
    setPreviews((p) => ({ ...p, [doc.id]: pages.map((x) => x.preview) }));
    for (const pg of pages) {
      setProgress({ label: `${name} — halaman ${pg.index} dari ${pages.length}`, done: pg.index - 1, total: pages.length });
      let res: AiPageResult | null = null, lastErr = "";
      for (let attempt = 0; attempt < 2 && !res; attempt++) {
        try {
          const r = await fetch("/api/extract", {
            method: "POST", headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ page: pg.index, totalPages: pages.length, input: pg.input, hint, carry: lastContext(doc.rows) }),
          });
          const j = await r.json();
          if (!r.ok) throw new Error(j.error || `Server ${r.status}`);
          res = j.result as AiPageResult;
        } catch (e) { lastErr = e instanceof Error ? e.message : "Gagal"; }
      }
      if (res) { doc.rows.push(...normalizePage(res, pg.index)); mergePrinted(doc, res); }
      else doc.pageNotes.push(`Halaman ${pg.index} GAGAL dibaca: ${lastErr}`);
    }
    setProgress({ label: name, done: pages.length, total: pages.length });
    return doc;
  }

  async function handleFiles(list: FileList | File[]) {
    setError("");
    const files = Array.from(list);
    const bad = files.find((f) => !OK_TYPES.includes(f.type) || f.size > MAX_MB * 1024 * 1024);
    if (bad) return setError(`"${bad.name}" tidak didukung. Gunakan PDF, JPG, atau PNG maksimal ${MAX_MB} MB.`);
    if (!files.length) return;
    try {
      const imgs = files.filter((f) => f.type.startsWith("image/"));
      const pdfs = files.filter((f) => f.type === "application/pdf");
      const results: RabDoc[] = [];
      if (imgs.length) {
        setProgress({ label: "Menyiapkan gambar…", done: 0, total: imgs.length });
        const pages = await Promise.all(imgs.map((f, i) => imageFileToPage(f, i + 1)));
        results.push(await extractDoc(imgs.length > 1 ? `${imgs[0].name} (+${imgs.length - 1})` : imgs[0].name, pages));
      }
      for (const f of pdfs) {
        setProgress({ label: `Membaca ${f.name}…`, done: 0, total: 1 });
        const pages = await pdfToPages(f, (d, t) => setProgress({ label: `Membaca ${f.name}…`, done: d, total: t }));
        results.push(await extractDoc(f.name, pages));
      }
      results.forEach(persist);
      if (results[0]) { setCurrent(results[0]); setPast([]); setFuture([]); }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Dokumen tidak dapat diproses.");
    } finally { setProgress(null); }
  }

  // ---------- edit + undo/redo ----------
  const setRows = (rows: RabRow[]) => setCurrent((d) => { if (!d) return d; const n = { ...d, rows }; persist(n); return n; });
  const snap = () => setCurrent((d) => { if (d) { setPast((p) => (p.length && p[p.length - 1] === d.rows ? p : [...p.slice(-99), d.rows])); setFuture([]); } return d; });
  const undo = () => { if (!current || !past.length) return; const prev = past[past.length - 1]; setPast(past.slice(0, -1)); setFuture([current.rows, ...future]); setRows(prev); };
  const redo = () => { if (!current || !future.length) return; const nx = future[0]; setFuture(future.slice(1)); setPast([...past, current.rows]); setRows(nx); };

  async function exportXlsx() {
    if (!current || !v) return;
    const buf = await workbookBuffer(current, v);
    const url = URL.createObjectURL(new Blob([buf], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }));
    const a = document.createElement("a");
    a.href = url; a.download = current.name.replace(/\.[^.]+$/, "") + " - RAB.xlsx"; a.click();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  }

  const stats = {
    total: docs.length,
    ok: docs.filter((d) => overallLevel(validate(d)) === "ok" && !d.pageNotes.some((n) => n.includes("GAGAL"))).length,
  };

  // ================= TAMPILAN =================
  if (current && v) {
    const level = overallLevel(v);
    const failed = current.pageNotes.filter((n) => n.includes("GAGAL"));
    return (
      <main className="mx-auto max-w-6xl px-3 pb-28 pt-4 md:px-6">
        <header className="mb-4 flex flex-wrap items-center gap-2">
          <button className="btn btn-ghost" onClick={() => setCurrent(null)}>Kembali</button>
          <h1 className="min-w-0 flex-1 truncate text-lg font-semibold text-navy-900">{current.name}</h1>
          <button className="btn btn-ghost" onClick={undo} disabled={!past.length}>Urungkan</button>
          <button className="btn btn-ghost" onClick={redo} disabled={!future.length}>Ulangi</button>
          <button className="btn btn-primary hidden md:inline-flex" onClick={exportXlsx}>Export Excel</button>
        </header>

        {failed.length > 0 && <div role="alert" className="mb-3 rounded-lg border border-red-300 bg-red-50 p-3 text-sm text-red-800">{failed.map((n, i) => <p key={i}>{n}</p>)}<p className="mt-1">Data halaman tersebut belum masuk. Proses ulang dokumen atau masukkan manual.</p></div>}

        <section className="mb-4 grid gap-2 rounded-lg bg-white p-3 shadow-sm md:grid-cols-4">
          <Stat label="Item sesuai" value={v.counts.ok} tone="text-emerald-600" />
          <Stat label="Perlu diperiksa" value={v.counts.warn} tone="text-amber-600" />
          <Stat label="Tidak sesuai" value={v.counts.error} tone="text-red-600" />
          <div className="text-sm">
            <p className="text-slate-500">Total hitung ulang</p>
            <p className="text-lg font-semibold tabular-nums text-navy-900">{fmtRp(v.grandComputed)}</p>
            {current.printed.grandTotal != null && <p className="text-xs text-slate-500">Tercetak {fmtRp(current.printed.grandTotal)}</p>}
          </div>
          {v.grand.length > 0 && <ul className="md:col-span-4">{v.grand.map((g, i) => <li key={i} className={`text-sm ${g.level === "error" ? "text-red-600" : "text-amber-700"}`}>{g.message}</li>)}</ul>}
          {v.suggestions.length > 0 && (
            <div className="rounded-lg bg-blue-50 p-3 text-sm text-slate-700 md:col-span-4">
              <p className="font-medium text-navy-900">Selisih ini kelipatan bulat dari satu bagian. Mungkin ada beberapa ruang identik yang rinciannya dicetak sekali.</p>
              <p className="mt-0.5 text-xs text-slate-500">Cocokkan dengan dokumen asli sebelum menerapkan. Tidak ada angka yang diubah sampai Anda menekan tombolnya.</p>
              <ul className="mt-2 space-y-1.5">
                {v.suggestions.map((sg) => (
                  <li key={sg.rowId} className="flex flex-wrap items-center gap-2">
                    <span>{sg.title} dikalikan {sg.multiplier} ruang{sg.fromText ? " (sesuai teks di dokumen)" : ""}</span>
                    <button className="btn btn-ghost !min-h-[36px]" onClick={() => { snap(); setRows(current.rows.map((r) => (r.id === sg.rowId ? { ...r, multiplier: sg.multiplier, edited: true } : r))); }}>Terapkan × {sg.multiplier}</button>
                  </li>
                ))}
              </ul>
            </div>
          )}
          {level === "ok" && <p className="text-sm text-emerald-700 md:col-span-4">Semua perhitungan sesuai dengan dokumen.</p>}
        </section>

        <ReviewTable doc={current} v={v} onChange={setRows} onSnap={snap} onShowPage={setViewPage} />

        <div className="fixed inset-x-0 bottom-0 border-t border-slate-200 bg-white p-3 md:hidden">
          <button className="btn btn-primary w-full" onClick={exportXlsx}>Export Excel</button>
        </div>

        {viewPage != null && (
          <div className="fixed inset-0 z-20 flex flex-col bg-black/70 p-3" onClick={() => setViewPage(null)}>
            <div className="mb-2 flex items-center justify-between text-white"><span className="text-sm">Halaman {viewPage}</span><button className="btn btn-ghost">Tutup</button></div>
            <div className="flex-1 overflow-auto rounded-lg bg-white">
              {previews[current.id]?.[viewPage - 1]
                ? /* eslint-disable-next-line @next/next/no-img-element */ <img src={previews[current.id][viewPage - 1]} alt={`Halaman ${viewPage}`} className="max-w-none" style={{ width: "160%" }} onClick={(e) => e.stopPropagation()} />
                : <p className="p-6 text-sm text-slate-600">Pratinjau hanya tersedia selama sesi pemrosesan. Unggah ulang dokumen untuk melihat halaman sumber.</p>}
            </div>
          </div>
        )}
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-3xl px-4 py-8 md:py-14">
      <h1 className="text-3xl font-bold tracking-tight text-navy-900 md:text-4xl">RAB Converter AI</h1>
      <p className="mt-2 text-slate-600">Ubah dokumen RAB menjadi Excel dalam hitungan detik.</p>

      <div
        onDragOver={(e) => { e.preventDefault(); setDrag(true); }} onDragLeave={() => setDrag(false)}
        onDrop={(e) => { e.preventDefault(); setDrag(false); handleFiles(e.dataTransfer.files); }}
        className={`mt-6 rounded-2xl border-2 border-dashed bg-white p-6 text-center md:p-10 ${drag ? "border-accent bg-accent-soft" : "border-slate-300"}`}
      >
        <button className="btn btn-primary w-full text-base md:w-auto md:px-8" disabled={!!progress} onClick={() => fileRef.current?.click()}>+ Upload PDF / JPG / PNG</button>
        <button className="btn btn-ghost mt-3 w-full md:ml-3 md:mt-0 md:w-auto" disabled={!!progress} onClick={() => camRef.current?.click()}>Ambil foto dari kamera</button>
        <p className="mt-3 text-xs text-slate-500">Bisa pilih beberapa file. Beberapa foto sekaligus dibaca sebagai halaman satu dokumen.</p>
        <input ref={fileRef} type="file" multiple accept="application/pdf,image/jpeg,image/png" className="hidden" onChange={(e) => { if (e.target.files) handleFiles(e.target.files); e.target.value = ""; }} />
        <input ref={camRef} type="file" accept="image/*" capture="environment" className="hidden" onChange={(e) => { if (e.target.files) handleFiles(e.target.files); e.target.value = ""; }} />
        <label className="mt-4 block text-left text-sm font-medium text-slate-700">Petunjuk untuk AI (opsional)
          <input value={hint} onChange={(e) => setHint(e.target.value)} placeholder='Contoh: ambil blok kolom "RAB CEKLIST", abaikan "RAB AWAL"' className="mt-1 min-h-[44px] w-full rounded-lg border border-slate-300 px-3 text-sm font-normal" />
        </label>
      </div>

      {progress && (
        <div role="status" className="mt-4 rounded-lg bg-white p-4 shadow-sm">
          <p className="text-sm font-medium text-navy-900">{progress.label}</p>
          <div className="mt-2 h-2 overflow-hidden rounded-full bg-slate-200"><div className="h-full bg-accent transition-all" style={{ width: `${Math.round((progress.done / Math.max(1, progress.total)) * 100)}%` }} /></div>
        </div>
      )}
      {error && <p role="alert" className="mt-4 rounded-lg border border-red-300 bg-red-50 p-3 text-sm text-red-800">{error}</p>}

      <section className="mt-8">
        <div className="mb-3 grid grid-cols-3 gap-2 text-center">
          <Tile label="File diproses" value={stats.total} />
          <Tile label="Berhasil sesuai" value={stats.ok} />
          <Tile label="Perlu diperiksa" value={stats.total - stats.ok} />
        </div>
        <h2 className="mb-2 text-sm font-semibold text-slate-700">Riwayat dokumen</h2>
        {docs.length === 0 ? <p className="rounded-lg bg-white p-6 text-center text-sm text-slate-500">Belum ada dokumen. Unggah RAB pertama Anda di atas.</p> : (
          <ul className="space-y-2">
            {docs.map((d) => {
              const dv = validate(d); const lv = overallLevel(dv);
              return (
                <li key={d.id} className="flex flex-wrap items-center gap-2 rounded-lg bg-white p-3 shadow-sm">
                  <span className={`h-3 w-3 rounded-full ${lv === "ok" ? "bg-emerald-500" : lv === "warn" ? "bg-amber-400" : "bg-red-500"}`} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">{d.name}</p>
                    <p className="text-xs text-slate-500">{new Date(d.createdAt).toLocaleString("id-ID")} · {d.pages} hal · {fmtRp(dv.grandComputed)}</p>
                  </div>
                  <button className="btn btn-ghost" onClick={() => { setCurrent(d); setPast([]); setFuture([]); }}>Buka</button>
                  <button className="btn btn-ghost" onClick={async () => { const b = await workbookBuffer(d, dv); const u = URL.createObjectURL(new Blob([b])); const a = document.createElement("a"); a.href = u; a.download = d.name.replace(/\.[^.]+$/, "") + " - RAB.xlsx"; a.click(); }}>Excel</button>
                  <button className="btn btn-ghost text-red-600" onClick={() => { if (confirm(`Hapus "${d.name}" dari riwayat?`)) setDocs((p) => { const n = p.filter((x) => x.id !== d.id); saveDocs(n); return n; }); }}>Hapus</button>
                </li>
              );
            })}
          </ul>
        )}
        <p className="mt-3 text-xs text-slate-500">Draft tersimpan di perangkat ini saja. File asli tidak disimpan di server.</p>
      </section>
    </main>
  );
}

const Stat = ({ label, value, tone }: { label: string; value: number; tone: string }) => (
  <div className="text-sm"><p className="text-slate-500">{label}</p><p className={`text-2xl font-semibold tabular-nums ${tone}`}>{value}</p></div>
);
const Tile = ({ label, value }: { label: string; value: number }) => (
  <div className="rounded-lg bg-white p-3 shadow-sm"><p className="text-2xl font-semibold tabular-nums text-navy-900">{value}</p><p className="text-xs text-slate-500">{label}</p></div>
);
