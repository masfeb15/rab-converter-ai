import type { AiPageResult, ExtractRequest } from "../types";

/** Antarmuka provider AI: ganti DeepSeek dengan penyedia lain tanpa mengubah bagian lain aplikasi. */
export interface ExtractionProvider {
  name: string;
  extractPage(req: ExtractRequest): Promise<AiPageResult>;
}

import { deepseekProvider } from "./deepseek";
export function getProvider(): ExtractionProvider {
  return deepseekProvider;
}
