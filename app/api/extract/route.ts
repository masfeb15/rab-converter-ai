import { NextResponse } from "next/server";
import { getProvider } from "@/lib/providers";
import type { ExtractRequest } from "@/lib/types";

export const maxDuration = 120;
const MAX_TEXT = 60_000;
const MAX_IMAGE_B64 = 6_000_000; // ~4,5 MB biner; klien mengecilkan gambar sebelum kirim

export async function POST(req: Request) {
  let body: ExtractRequest;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Body bukan JSON valid" }, { status: 400 });
  }
  const inp = body?.input;
  if (!inp || (inp.type !== "text" && inp.type !== "image")) return NextResponse.json({ error: "Input halaman tidak valid" }, { status: 400 });
  if (inp.type === "text" && (!inp.text.trim() || inp.text.length > MAX_TEXT)) return NextResponse.json({ error: "Teks halaman kosong atau terlalu panjang" }, { status: 400 });
  if (inp.type === "image" && (!/^data:image\/(jpeg|png|webp|gif);base64,/.test(inp.dataUrl) || inp.dataUrl.length > MAX_IMAGE_B64))
    return NextResponse.json({ error: "Gambar tidak valid atau terlalu besar" }, { status: 400 });

  try {
    const result = await getProvider().extractPage(body);
    return NextResponse.json({ result });
  } catch (e) {
    const msg = e instanceof Error ? e.message : "Gagal memproses halaman";
    return NextResponse.json({ error: msg }, { status: 502 });
  }
}
