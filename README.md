# RAB Converter AI — Phase 1 (MVP)

UPLOAD → AI SCAN → REVIEW → EXPORT EXCEL. Next.js 14 + TypeScript + Tailwind, ExcelJS, pdf.js, DeepSeek (vision).

## Jalankan
```bash
npm install
cp .env.example .env.local     # isi DEEPSEEK_API_KEY
npm run dev                    # http://localhost:3000
npm run selftest               # uji validasi + Excel (tanpa API key)
```
Deploy: Vercel paling mudah (set env var `DEEPSEEK_API_KEY`). Cloudflare Pages butuh adaptor OpenNext.
API key hanya dipakai di `app/api/extract/route.ts` (server), tidak pernah dikirim ke browser.

## Cara kerja
1. **Browser** (`lib/pdf.ts`): PDF digital -> teks per halaman (hemat, akurat). PDF scan / JPG / PNG -> gambar (dikecilkan, orientasi EXIF dibetulkan).
2. **Server** (`/api/extract`): satu halaman per request ke DeepSeek, keluaran JSON terstruktur (`lib/prompt.ts`). Konteks section/grup halaman sebelumnya ikut dikirim agar tabel yang terpotong tersambung.
3. **Normalisasi** (`lib/normalize.ts`): nilai asli OCR disimpan di `row.raw`, tidak pernah tertimpa edit.
4. **Validasi** (`lib/validate.ts`): vol × harga = total, subtotal section/grup, grand total, PPN 11%, angka tidak terbaca, keyakinan rendah, duplikat antar-halaman. Hijau / kuning / merah.
5. **Review** (`components/ReviewTable.tsx`): edit sel, tambah/hapus baris, cari, filter "perlu diperiksa", undo/redo, link ke halaman & baris sumber. Angka sumber tidak diubah otomatis: tombol "Pakai hitungan" butuh klik pengguna.
6. **Export** (`lib/excel.ts`): sheet RAB DETAIL (formula aktif), RINGKASAN, HASIL OCR (nilai asli + status + catatan).

Ganti AI: tambah file di `lib/providers/` yang mengimplementasikan `ExtractionProvider`, lalu ubah `getProvider()`.

## Status jujur
- Teruji: logika validasi, parser angka, workbook (formula dihitung ulang benar di LibreOffice: R. OK MAYOR Kaliwates = 32.305.255), typecheck, build produksi.
- **Belum teruji dengan DeepSeek sungguhan** (tidak ada API key di lingkungan pembuatan). Uji pertama dengan 5 dokumen contoh, lalu setel `lib/prompt.ts`.
- Belum ada: salin-tempel dari Excel, sort, export "sesuai format asli", dua blok kolom sekaligus (sementara pakai kolom "Petunjuk untuk AI"), PWA (manifest, service worker, ikon: Phase 3), statistik/template (Phase 4).
- Riwayat disimpan di localStorage perangkat (tanpa gambar). Pratinjau halaman hanya ada selama sesi pemrosesan.
