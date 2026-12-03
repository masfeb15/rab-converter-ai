import type { AiPageResult, ExtractRequest } from "../types";
import { SYSTEM_PROMPT, userPrompt } from "../prompt";
import type { ExtractionProvider } from "./index";

function parseJson(text: string): AiPageResult {
  const clean = text.replace(/^\s*```(?:json)?/i, "").replace(/```\s*$/, "").trim();
  const start = clean.indexOf("{"), end = clean.lastIndexOf("}");
  if (start < 0 || end < start) throw new Error("Respons AI bukan JSON");
  const obj = JSON.parse(clean.slice(start, end + 1));
  if (!obj || !Array.isArray(obj.rows)) throw new Error("JSON AI tidak memuat 'rows'");
  return obj as AiPageResult;
}

async function call(body: unknown, signal: AbortSignal) {
  const key = process.env.DEEPSEEK_API_KEY;
  if (!key) throw new Error("DEEPSEEK_API_KEY belum diset di server");
  const base = process.env.DEEPSEEK_BASE_URL || "https://api.deepseek.com";
  const res = await fetch(`${base}/chat/completions`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}` },
    body: JSON.stringify(body),
    signal,
  });
  const text = await res.text();
  if (!res.ok) {
    const err = new Error(`DeepSeek ${res.status}: ${text.slice(0, 300)}`) as Error & { status?: number };
    err.status = res.status;
    throw err;
  }
  return JSON.parse(text).choices?.[0]?.message?.content as string;
}

export const deepseekProvider: ExtractionProvider = {
  name: "deepseek",
  async extractPage(req: ExtractRequest) {
    const isText = req.input.type === "text";
    const intro = userPrompt({ ...req, isText });
    const userContent =
      req.input.type === "text"
        ? `${intro}\n\n<<<HALAMAN\n${req.input.text}\nHALAMAN>>>`
        : [
            { type: "text", text: intro },
            { type: "image_url", image_url: { url: req.input.dataUrl, detail: "high" } },
          ];
    const base = {
      model: process.env.DEEPSEEK_MODEL || "deepseek-flash",
      temperature: 0,
      max_tokens: 8000,
      messages: [
        { role: "system", content: SYSTEM_PROMPT },
        { role: "user", content: userContent },
      ],
    };
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 110_000);
    try {
      let content: string;
      try {
        content = await call({ ...base, response_format: { type: "json_object" } }, ctrl.signal);
      } catch (e) {
        // Beberapa model/input menolak response_format; ulangi tanpa itu.
        if ((e as { status?: number }).status === 400) content = await call(base, ctrl.signal);
        else throw e;
      }
      return parseJson(content);
    } finally {
      clearTimeout(timer);
    }
  },
};
