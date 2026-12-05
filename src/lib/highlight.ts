import hljs from "highlight.js/lib/core";
import bash from "highlight.js/lib/languages/bash";
import css from "highlight.js/lib/languages/css";
import javascript from "highlight.js/lib/languages/javascript";
import json from "highlight.js/lib/languages/json";
import python from "highlight.js/lib/languages/python";
import rust from "highlight.js/lib/languages/rust";
import sql from "highlight.js/lib/languages/sql";
import typescript from "highlight.js/lib/languages/typescript";
import xml from "highlight.js/lib/languages/xml";

hljs.registerLanguage("bash", bash);
hljs.registerLanguage("css", css);
hljs.registerLanguage("javascript", javascript);
hljs.registerLanguage("json", json);
hljs.registerLanguage("python", python);
hljs.registerLanguage("rust", rust);
hljs.registerLanguage("sql", sql);
hljs.registerLanguage("typescript", typescript);
hljs.registerLanguage("xml", xml);

export interface Highlighted {
  html: string;
  language: string;
}

export function detectLanguage(code: string, category: string): string | null {
  if (category === "command") return "bash";
  if (category === "config") {
    const trimmed = code.trim();
    if (trimmed.startsWith("{") || trimmed.startsWith("[")) return "json";
    if (trimmed.includes("=") && !trimmed.includes("{")) return "bash";
  }
  if (category !== "code") return null;
  const trimmed = code.trim();
  if (trimmed.startsWith("{") || trimmed.startsWith("[")) return "json";
  if (
    /\bfn\s+\w+|\blet\s+mut\b|\bimpl\b|\bpub\s+(struct|enum|fn)\b|#\[derive/.test(code)
  ) {
    return "rust";
  }
  if (/\bSELECT\b[\s\S]*\bFROM\b/i.test(code)) return "sql";
  if (/^\s*(def|class)\s+\w+|^\s*import\s+\w+/m.test(code)) return "python";
  if (/\binterface\s+\w+|\btype\s+\w+\s*=|\bconst\s+\w+\s*:/.test(code)) {
    return "typescript";
  }
  if (/\bfunction\b|\bconst\b|\blet\b|=>/.test(code)) return "javascript";
  if (trimmed.startsWith("<")) return "xml";
  if (/\b(cargo|npm|pnpm|git|docker|kubectl|Get-|Set-|\$env:)\b/.test(code)) {
    return "bash";
  }
  return null;
}

export function highlight(code: string, category: string): Highlighted | null {
  const language = detectLanguage(code, category);
  if (!language) return null;
  try {
    return {
      language,
      html: hljs.highlight(code, { language, ignoreIllegals: true }).value,
    };
  } catch {
    return null;
  }
}
