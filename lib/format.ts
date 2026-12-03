const nf = new Intl.NumberFormat("id-ID", { maximumFractionDigits: 2 });
export const fmtNum = (n: number | null | undefined) => (n == null ? "" : nf.format(n));
export const fmtRp = (n: number | null | undefined) => (n == null ? "" : "Rp " + nf.format(Math.round(n)));

/** Parse angka gaya Indonesia (1.234.567,5) maupun Inggris (1,234,567.5). Tidak menebak: gagal -> null. */
export function parseNum(input: string): number | null {
  const t = input.replace(/[^\d.,-]/g, "");
  if (!/\d/.test(t)) return null;
  const dot = t.lastIndexOf("."), comma = t.lastIndexOf(",");
  let norm: string;
  if (dot >= 0 && comma >= 0) norm = comma > dot ? t.replace(/\./g, "").replace(",", ".") : t.replace(/,/g, "");
  else if (comma >= 0) norm = /^-?\d{1,3}(,\d{3})+$/.test(t) ? t.replace(/,/g, "") : t.replace(",", ".");
  else if (dot >= 0) norm = /^-?\d{1,3}(\.\d{3})+$/.test(t) ? t.replace(/\./g, "") : t;
  else norm = t;
  const n = Number(norm);
  return Number.isFinite(n) ? n : null;
}
