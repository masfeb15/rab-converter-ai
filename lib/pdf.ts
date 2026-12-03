"use client";
import type { PageInput } from "./types";

export interface SourcePage { index: number; input: PageInput; preview: string; mode: "text" | "image" }

const MIN_TEXT_CHARS = 150; // di bawah ini dianggap scan -> pakai gambar
const MAX_SIDE = 2200;

async function loadPdfjs() {
  const pdfjs = await import("pdfjs-dist");
  pdfjs.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs"; // disalin ke /public oleh scripts/copy-worker.mjs
  return pdfjs;
}

function canvasToJpeg(c: HTMLCanvasElement, q = 0.88) { return c.toDataURL("image/jpeg", q); }

/** Kecilkan gambar (foto HP bisa 12MP+) dan hormati orientasi EXIF. */
export async function imageFileToPage(file: File, index: number): Promise<SourcePage> {
  const bmp = await createImageBitmap(file, { imageOrientation: "from-image" });
  const k = Math.min(1, MAX_SIDE / Math.max(bmp.width, bmp.height));
  const c = document.createElement("canvas");
  c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
  const ctx = c.getContext("2d")!;
  ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, c.width, c.height);
  ctx.drawImage(bmp, 0, 0, c.width, c.height);
  const dataUrl = canvasToJpeg(c);
  return { index, input: { type: "image", dataUrl }, preview: dataUrl, mode: "image" };
}

/** Susun ulang teks PDF menjadi baris berdasarkan posisi Y, kolom dipisah tab. */
function itemsToText(items: Array<{ str: string; transform: number[] }>): string {
  const lines: { y: number; parts: { x: number; s: string }[] }[] = [];
  for (const it of items) {
    if (!it.str.trim()) continue;
    const y = it.transform[5], x = it.transform[4];
    let line = lines.find((l) => Math.abs(l.y - y) < 3);
    if (!line) lines.push((line = { y, parts: [] }));
    line.parts.push({ x, s: it.str });
  }
  return lines.sort((a, b) => b.y - a.y).map((l) => l.parts.sort((a, b) => a.x - b.x).map((p) => p.s.trim()).join("\t")).join("\n");
}

export async function pdfToPages(file: File, onProgress?: (done: number, total: number) => void): Promise<SourcePage[]> {
  const pdfjs = await loadPdfjs();
  const pdf = await pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise;
  const out: SourcePage[] = [];
  for (let i = 1; i <= pdf.numPages; i++) {
    const page = await pdf.getPage(i);
    const text = itemsToText((await page.getTextContent()).items as never);
    // Selalu render pratinjau; kirim teks bila halaman PDF digital, gambar bila scan.
    const vp1 = page.getViewport({ scale: 1 });
    const scale = Math.min(2.5, MAX_SIDE / Math.max(vp1.width, vp1.height));
    const vp = page.getViewport({ scale });
    const c = document.createElement("canvas");
    c.width = Math.round(vp.width); c.height = Math.round(vp.height);
    await page.render({ canvasContext: c.getContext("2d")!, viewport: vp }).promise;
    const dataUrl = canvasToJpeg(c);
    const digital = text.replace(/\s/g, "").length >= MIN_TEXT_CHARS;
    out.push({ index: i, input: digital ? { type: "text", text } : { type: "image", dataUrl }, preview: dataUrl, mode: digital ? "text" : "image" });
    onProgress?.(i, pdf.numPages);
  }
  return out;
}
