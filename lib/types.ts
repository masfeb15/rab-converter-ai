export type RowKind = "section" | "group" | "heading" | "item" | "note";

/** Nilai asli hasil OCR/AI. Tidak pernah ditimpa oleh edit pengguna. */
export interface RawValues {
  no: string | null;
  desc: string | null;
  vol: number | null;
  unit: string | null;
  price: number | null;
  total: number | null;
}

export interface RabRow {
  id: string;
  kind: RowKind;
  no: string;            // "I", "A", "1", "-" ...
  desc: string;
  vol: number | null;
  unit: string;
  price: number | null;
  total: number | null;  // total tercetak/terbaca (item). Dihitung ulang saat validasi.
  printedTotal: number | null; // subtotal tercetak untuk section/group
  multiplier?: number;   // pengali section/group (mis. 3 ruang identik yang rinciannya dicetak sekali). Default 1
  page: number;          // halaman sumber (1-based)
  srcLine: number;       // urutan baris pada halaman sumber (1-based)
  confidence: number;    // 0..1 dari AI
  unreadable: string[];  // nama field yang ditandai tidak terbaca
  raw: RawValues;        // nilai asli OCR
  edited: boolean;
}

export interface RabDoc {
  id: string;
  name: string;
  pages: number;
  createdAt: string;
  rows: RabRow[];
  printed: { grandTotal: number | null; ppn: number | null; afterPpn: number | null };
  pageNotes: string[];
}

export type Level = "ok" | "warn" | "error";
export interface Issue { level: Level; message: string }
export interface RowCheck { level: Level; issues: Issue[]; computed?: number }

export interface MultiplierSuggestion { rowId: string; title: string; multiplier: number; fromText: boolean }

export interface Validation {
  byRow: Record<string, RowCheck>;
  sectionSums: Record<string, number>; // id section/group -> nilai (sudah dikali pengali)
  sectionBase: Record<string, number>; // id section/group -> jumlah sebelum pengali
  grandComputed: number;
  grand: Issue[];
  suggestions: MultiplierSuggestion[];
  counts: { ok: number; warn: number; error: number };
}

/** Respons mentah dari AI per halaman (sebelum dinormalisasi). */
export interface AiPageResult {
  rows: Array<{
    kind?: string; no?: string | null; desc?: string | null;
    vol?: number | null; unit?: string | null; price?: number | null; total?: number | null;
    printed_total?: number | null; confidence?: number | null; unreadable?: string[] | null;
  }>;
  grand_total?: number | null; ppn?: number | null; after_ppn?: number | null;
  notes?: string | null;
}

export type PageInput =
  | { type: "text"; text: string }
  | { type: "image"; dataUrl: string };

export interface ExtractRequest {
  page: number;
  totalPages: number;
  input: PageInput;
  hint?: string;
  carry?: { section?: string; group?: string };
}
