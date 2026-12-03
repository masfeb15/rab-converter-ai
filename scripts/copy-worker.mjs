// Salin worker pdf.js ke /public agar tidak diproses minifier webpack (dan bisa di-cache PWA).
import { copyFileSync, mkdirSync, existsSync } from "node:fs";
const src = "node_modules/pdfjs-dist/build/pdf.worker.min.mjs";
if (existsSync(src)) { mkdirSync("public", { recursive: true }); copyFileSync(src, "public/pdf.worker.min.mjs"); }
