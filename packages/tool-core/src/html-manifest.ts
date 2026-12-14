import { validateToolManifest, type ToolManifest } from "./manifest";

export const HTML_MANIFEST_SCRIPT_ID = "alp0-tool-manifest";

const SCRIPT_LOOKAHEAD = `(?=[^>]*\\sid\\s*=\\s*(?:"${HTML_MANIFEST_SCRIPT_ID}"|'${HTML_MANIFEST_SCRIPT_ID}'|${HTML_MANIFEST_SCRIPT_ID}(?=\\s|/?>)))`;
const MANIFEST_SCRIPT_SOURCE = `<script\\b${SCRIPT_LOOKAHEAD}[^>]*>([\\s\\S]*?)<\\/script\\s*>`;

function manifestScriptRegExp(): RegExp {
  return new RegExp(MANIFEST_SCRIPT_SOURCE, "i");
}

/** JSON safe to place inside a `<script type="application/json">` element. */
export function serializeManifestForHtml(manifest: ToolManifest): string {
  return JSON.stringify(manifest, null, 2)
    .replace(/</g, "\\u003c")
    .replace(/\u2028/g, "\\u2028")
    .replace(/\u2029/g, "\\u2029");
}

/**
 * Inserts or replaces the embedded manifest block in a single-file HTML tool.
 * Existing metadata blocks with the reserved id are replaced.
 */
export function embedManifestInHtml(html: string, manifest: ToolManifest): string {
  const tag = `<script type="application/json" id="${HTML_MANIFEST_SCRIPT_ID}">\n${serializeManifestForHtml(manifest)}\n</script>`;
  const regex = manifestScriptRegExp();
  if (regex.test(html)) {
    return html.replace(regex, () => tag);
  }
  if (/<head\b[^>]*>/i.test(html)) {
    return html.replace(/<head\b[^>]*>/i, (match) => `${match}\n${tag}`);
  }
  if (/<html\b[^>]*>/i.test(html)) {
    return html.replace(/<html\b[^>]*>/i, (match) => `${match}\n<head>\n${tag}\n</head>`);
  }
  return `${tag}\n${html}`;
}

export interface HtmlManifestExtraction {
  present: boolean;
  value: unknown | null;
  error: string | null;
}

export function extractManifestFromHtml(html: string): HtmlManifestExtraction {
  const match = manifestScriptRegExp().exec(html);
  if (!match) {
    return { present: false, value: null, error: null };
  }
  const text = (match[1] ?? "").trim();
  if (!text) {
    return { present: true, value: null, error: "工具元数据脚本为空" };
  }
  try {
    return { present: true, value: JSON.parse(text) as unknown, error: null };
  } catch {
    return { present: true, value: null, error: "工具元数据不是合法的 JSON" };
  }
}

export type HtmlManifestReadResult =
  | { ok: true; present: true; manifest: ToolManifest }
  | { ok: false; present: true; issues: { path: string; message: string }[] };

export function readEmbeddedManifest(html: string): HtmlManifestReadResult {
  const extraction = extractManifestFromHtml(html);
  if (!extraction.present) {
    return { ok: false, present: true, issues: [{ path: "", message: "未找到嵌入的工具元数据" }] };
  }
  if (extraction.error) {
    return { ok: false, present: true, issues: [{ path: "", message: extraction.error }] };
  }
  const validation = validateToolManifest(extraction.value);
  if (!validation.ok) {
    return { ok: false, present: true, issues: validation.issues };
  }
  return { ok: true, present: true, manifest: validation.manifest };
}
