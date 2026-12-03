"use client";
import type { RabDoc } from "./types";

const KEY = "rab-converter:docs:v1";

export function loadDocs(): RabDoc[] {
  try { return JSON.parse(localStorage.getItem(KEY) || "[]"); } catch { return []; }
}
/** Simpan draft di perangkat (tanpa gambar). Gagal menyimpan tidak boleh menghentikan kerja. */
export function saveDocs(docs: RabDoc[]) {
  try { localStorage.setItem(KEY, JSON.stringify(docs.slice(0, 30))); } catch { /* kuota penuh */ }
}
