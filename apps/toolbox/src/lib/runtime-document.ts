import { bytesToBase64, type ToolManifest } from "@alp0/tool-core";
import { mimeTypeForPath } from "./mime";
import {
  TOOL_BRIDGE_CHANNEL,
  TOOL_BRIDGE_READ_FILE,
  TOOL_BRIDGE_READ_FILE_RESULT,
} from "./tool-bridge";

export interface RuntimeDocumentResult {
  html: string;
  warnings: string[];
}

interface RuntimeBuildContext {
  manifest: ToolManifest;
  files: Record<string, Uint8Array>;
  warnings: Set<string>;
  dataUrls: Map<string, string>;
}

const SCHEME_PATTERN = /^[a-z][a-z0-9+.-]*:/i;
const textDecoder = new TextDecoder();

function decodeFile(files: Record<string, Uint8Array>, path: string): string {
  const bytes = files[path];
  if (!bytes) {
    throw new Error(`缺少工具文件：${path}`);
  }
  return textDecoder.decode(bytes);
}

function isExternalReference(reference: string): boolean {
  return reference.startsWith("//") || SCHEME_PATTERN.test(reference);
}

/**
 * Resolves a reference inside a tool package. External URLs, data URLs and
 * fragment-only references are intentionally not resolved here.
 */
function resolveLocalFile(
  reference: string,
  baseFilePath: string,
  context: RuntimeBuildContext,
): string | null {
  const value = reference.trim();
  if (!value || value.startsWith("#") || value.startsWith("?")) {
    return null;
  }
  if (isExternalReference(value)) {
    return null;
  }
  const directory = baseFilePath
    .split("/")
    .slice(0, -1)
    .map(encodeURIComponent)
    .join("/");
  let resolved: URL;
  try {
    resolved = new URL(
      value,
      `https://alp0.local/${directory ? `${directory}/` : ""}`,
    );
  } catch {
    context.warnings.add(`无法解析资源引用：「${reference}」`);
    return null;
  }
  if (resolved.protocol !== "https:" || resolved.hostname !== "alp0.local") {
    return null;
  }
  let pathname = resolved.pathname;
  try {
    pathname = decodeURIComponent(pathname);
  } catch {
    // Keep the encoded path if it is not valid percent-encoding.
  }
  const path = pathname.replace(/^\/+/, "");
  if (Object.hasOwn(context.files, path)) {
    return path;
  }
  context.warnings.add(`未找到本地资源「${reference}」（引用自 ${baseFilePath}）`);
  return null;
}

function getDataUrl(filePath: string, context: RuntimeBuildContext): string | null {
  const cached = context.dataUrls.get(filePath);
  if (cached) {
    return cached;
  }
  const bytes = context.files[filePath];
  if (!bytes) {
    return null;
  }
  const url = `data:${mimeTypeForPath(filePath)};base64,${bytesToBase64(bytes)}`;
  context.dataUrls.set(filePath, url);
  return url;
}

/** Inlines `@import` rules and rewrites local `url(...)` references to data URLs. */
function rewriteCss(
  cssText: string,
  baseFilePath: string,
  context: RuntimeBuildContext,
  seen = new Set<string>(),
): string {
  let output = cssText;
  output = output.replace(
    /@import\s+(?:url\(\s*)?(?:"([^"]+)"|'([^']+)'|([^'")\s]+))\s*\)?\s*([^;]*);/gi,
    (match, doubleQuoted: string | undefined, singleQuoted: string | undefined, bare: string | undefined, condition: string | undefined) => {
      const reference = doubleQuoted ?? singleQuoted ?? bare ?? "";
      const local = resolveLocalFile(reference, baseFilePath, context);
      if (!local) {
        return match;
      }
      if (seen.has(local)) {
        context.warnings.add(`CSS 存在循环 @import：「${reference}」`);
        return "";
      }
      const nextSeen = new Set(seen);
      nextSeen.add(local);
      const imported = rewriteCss(decodeFile(context.files, local), local, context, nextSeen);
      const media = (condition ?? "").trim();
      return media ? `@media ${media} { ${imported} }` : imported;
    },
  );
  output = output.replace(
    /url\(\s*(?:"([^"]*)"|'([^']*)'|([^'")\s]+))\s*\)/gi,
    (match, doubleQuoted: string | undefined, singleQuoted: string | undefined, bare: string | undefined) => {
      const reference = doubleQuoted ?? singleQuoted ?? bare ?? "";
      const local = resolveLocalFile(reference, baseFilePath, context);
      if (!local) {
        return match;
      }
      const dataUrl = getDataUrl(local, context);
      return dataUrl ? `url("${dataUrl}")` : match;
    },
  );
  return output;
}

function rewriteSrcset(srcset: string, context: RuntimeBuildContext): string {
  if (!srcset || srcset.includes("data:")) {
    return srcset;
  }
  return srcset
    .split(",")
    .map((candidate) => {
      const trimmed = candidate.trim();
      if (!trimmed) {
        return trimmed;
      }
      const whitespace = trimmed.search(/\s/u);
      const reference = whitespace === -1 ? trimmed : trimmed.slice(0, whitespace);
      const descriptor = whitespace === -1 ? "" : trimmed.slice(whitespace);
      const local = resolveLocalFile(reference, context.manifest.entry, context);
      if (!local) {
        return trimmed;
      }
      const dataUrl = getDataUrl(local, context);
      return dataUrl ? `${dataUrl}${descriptor}` : trimmed;
    })
    .join(", ");
}

function warnAboutModuleImports(
  code: string,
  filePath: string,
  warnings: Set<string>,
): void {
  const patterns = [
    /\b(?:import|export)\s+(?:[^'";]*?\s+from\s+)?["']([^"']+)["']/g,
    /\bimport\s*\(\s*["']([^"']+)["']\s*\)/g,
  ];
  for (const pattern of patterns) {
    let match: RegExpExecArray | null;
    while ((match = pattern.exec(code)) !== null) {
      const specifier = match[1]!;
      if (isExternalReference(specifier)) {
        continue;
      }
      warnings.add(
        `模块脚本「${filePath}」引用了「${specifier}」；浏览器预览的降级运行时只支持单文件模块脚本，不会解析相对或裸模块依赖。桌面版支持完整 ES module。`,
      );
    }
  }
}

function createCspMeta(documentNode: Document): HTMLMetaElement {
  const meta = documentNode.createElement("meta");
  meta.setAttribute("http-equiv", "Content-Security-Policy");
  meta.setAttribute(
    "content",
    [
      "default-src 'none'",
      "script-src 'unsafe-inline' 'unsafe-eval' 'wasm-unsafe-eval' data: blob:",
      "style-src 'unsafe-inline' data: blob:",
      "img-src data: blob:",
      "font-src data: blob:",
      "media-src data: blob:",
      "connect-src 'none'",
      "worker-src blob:",
      "frame-src data: blob:",
      "object-src 'none'",
      "base-uri 'none'",
      "form-action 'none'",
      "manifest-src 'none'",
    ].join("; "),
  );
  return meta;
}

function bridgeScript(entryPath: string): string {
  const directory = entryPath
    .split("/")
    .slice(0, -1)
    .map(encodeURIComponent)
    .join("/");
  const entryBase = `https://alp0.local/${directory ? `${directory}/` : ""}`;
  return `(function () {
  "use strict";
  if (window.__alp0ToolBridge) return;
  window.__alp0ToolBridge = true;
  var CHANNEL = ${JSON.stringify(TOOL_BRIDGE_CHANNEL)};
  var READ_FILE = ${JSON.stringify(TOOL_BRIDGE_READ_FILE)};
  var READ_FILE_RESULT = ${JSON.stringify(TOOL_BRIDGE_READ_FILE_RESULT)};
  var ENTRY_BASE = ${JSON.stringify(entryBase)};
  var pending = new Map();
  var nextRequestId = 1;

  window.addEventListener("message", function (event) {
    if (event.source !== window.parent) return;
    var message = event.data;
    if (!message || message.channel !== CHANNEL || message.type !== READ_FILE_RESULT) return;
    var waiter = pending.get(message.requestId);
    if (!waiter) return;
    pending.delete(message.requestId);
    window.clearTimeout(waiter.timer);
    if (message.ok) {
      waiter.resolve(message);
    } else {
      waiter.reject({
        status: typeof message.status === "number" ? message.status : 404,
        message: typeof message.message === "string" ? message.message : "File not found"
      });
    }
  });

  function requestFile(path) {
    return new Promise(function (resolve, reject) {
      var requestId = nextRequestId++;
      var timer = window.setTimeout(function () {
        if (!pending.has(requestId)) return;
        pending.delete(requestId);
        reject({ status: 504, message: "Timed out reading tool file" });
      }, 15000);
      pending.set(requestId, { resolve: resolve, reject: reject, timer: timer });
      window.parent.postMessage({
        channel: CHANNEL,
        type: READ_FILE,
        requestId: requestId,
        path: path
      }, "*");
    });
  }

  function decodeBase64(base64) {
    var binary = window.atob(base64);
    var bytes = new Uint8Array(binary.length);
    for (var index = 0; index < binary.length; index += 1) {
      bytes[index] = binary.charCodeAt(index);
    }
    return bytes;
  }

  function resolveLocal(input) {
    var raw = null;
    if (typeof input === "string") {
      raw = input;
    } else if (typeof URL !== "undefined" && input instanceof URL) {
      raw = input.href;
    } else if (input && typeof input === "object" && typeof input.url === "string") {
      raw = input.url;
    }
    if (typeof raw !== "string") return null;
    var url;
    try {
      url = new URL(raw, ENTRY_BASE);
    } catch (error) {
      return null;
    }
    if (url.protocol !== "https:" || url.hostname !== "alp0.local") return null;
    var pathname = url.pathname;
    try {
      pathname = decodeURIComponent(pathname);
    } catch (error) {
      // Keep the raw pathname when decoding fails.
    }
    return { path: pathname.replace(/^\\/+/, "") };
  }

  var nativeFetch = typeof window.fetch === "function" ? window.fetch.bind(window) : null;
  window.fetch = function (input, init) {
    var local = resolveLocal(input);
    if (!local) {
      if (!nativeFetch) return Promise.reject(new TypeError("fetch is not available"));
      return nativeFetch(input, init);
    }
    var method = "GET";
    if (init && typeof init.method === "string") {
      method = init.method;
    } else if (input && typeof input === "object" && typeof input.method === "string") {
      method = input.method;
    }
    method = method.toUpperCase();
    if (method !== "GET" && method !== "HEAD") {
      return Promise.resolve(new Response(null, { status: 405, statusText: "Method Not Allowed" }));
    }
    return requestFile(local.path).then(function (response) {
      var bytes = decodeBase64(response.contentBase64 || "");
      return new Response(method === "HEAD" ? null : bytes, {
        status: 200,
        headers: { "Content-Type": response.mimeType || "application/octet-stream" }
      });
    }).catch(function (error) {
      var status = error && typeof error.status === "number" ? error.status : 404;
      var message = error && typeof error.message === "string" ? error.message : "File not found";
      return new Response(message, {
        status: status,
        headers: { "Content-Type": "text/plain;charset=utf-8" }
      });
    });
  };
})();`;
}

/**
 * Builds a single self-contained HTML document for a tool:
 * - local stylesheets, scripts, images, fonts and CSS url() assets are inlined;
 * - a runtime bridge intercepts fetch() for local package files (so relative
 *   JSON/data requests keep working without network access);
 * - tools without the network permission receive a restrictive CSP meta;
 * - tool-provided CSP/base tags are replaced by the runtime's own resource policy.
 */
export function buildRuntimeDocument(
  manifest: ToolManifest,
  files: Record<string, Uint8Array>,
): RuntimeDocumentResult {
  const entryBytes = files[manifest.entry];
  if (!entryBytes) {
    throw new Error(`工具入口文件 ${manifest.entry} 不存在，请重新安装该工具。`);
  }

  const documentNode = new DOMParser().parseFromString(
    textDecoder.decode(entryBytes),
    "text/html",
  );
  const head = documentNode.head;
  const body = documentNode.body;
  if (!head || !body) {
    throw new Error("无法解析工具入口 HTML。");
  }

  for (const meta of Array.from(documentNode.querySelectorAll("meta[http-equiv]"))) {
    if ((meta.getAttribute("http-equiv") ?? "").toLowerCase() === "content-security-policy") {
      meta.remove();
    }
  }
  for (const meta of Array.from(documentNode.querySelectorAll("meta[charset]"))) {
    meta.remove();
  }
  for (const base of Array.from(documentNode.querySelectorAll("base"))) {
    base.remove();
  }

  const context: RuntimeBuildContext = {
    manifest,
    files,
    warnings: new Set<string>(),
    dataUrls: new Map<string, string>(),
  };
  const entryPath = manifest.entry;

  // Inline CSS embedded in the document first.
  for (const style of Array.from(documentNode.querySelectorAll("style"))) {
    style.textContent = rewriteCss(style.textContent ?? "", entryPath, context);
  }
  for (const element of Array.from(documentNode.querySelectorAll("[style]"))) {
    const style = element.getAttribute("style");
    if (style) {
      element.setAttribute("style", rewriteCss(style, entryPath, context));
    }
  }

  // Stylesheets, icons and preload hints.
  for (const link of Array.from(documentNode.querySelectorAll("link"))) {
    const href = link.getAttribute("href");
    if (!href) {
      continue;
    }
    const relations = new Set(
      (link.getAttribute("rel") ?? "")
        .toLowerCase()
        .split(/\s+/u)
        .filter(Boolean),
    );
    if (relations.has("stylesheet")) {
      const local = resolveLocalFile(href, entryPath, context);
      if (!local) {
        continue;
      }
      const style = documentNode.createElement("style");
      const media = link.getAttribute("media");
      if (media) {
        style.setAttribute("media", media);
      }
      const seen = new Set<string>([local]);
      style.textContent = rewriteCss(decodeFile(files, local), local, context, seen);
      link.replaceWith(style);
      continue;
    }
    if (
      relations.has("icon") ||
      relations.has("apple-touch-icon") ||
      relations.has("mask-icon")
    ) {
      const local = resolveLocalFile(href, entryPath, context);
      const dataUrl = local ? getDataUrl(local, context) : null;
      if (dataUrl) {
        link.setAttribute("href", dataUrl);
      }
      continue;
    }
    if (
      relations.has("preload") ||
      relations.has("modulepreload") ||
      relations.has("prefetch") ||
      relations.has("prerender")
    ) {
      if (resolveLocalFile(href, entryPath, context)) {
        link.remove();
      }
    }
  }

  // Inline local scripts, preserving module semantics and defer/async timing.
  for (const script of Array.from(documentNode.querySelectorAll("script[src]"))) {
    const src = script.getAttribute("src");
    if (!src) {
      continue;
    }
    const local = resolveLocalFile(src, entryPath, context);
    if (!local) {
      continue;
    }
    const code = decodeFile(files, local);
    const type = (script.getAttribute("type") ?? "").trim().toLowerCase();
    if (type === "module") {
      warnAboutModuleImports(code, local, context.warnings);
    }
    const delayed =
      type !== "module" &&
      (script.hasAttribute("defer") || script.hasAttribute("async"));
    script.removeAttribute("src");
    script.removeAttribute("integrity");
    script.removeAttribute("crossorigin");
    script.removeAttribute("referrerpolicy");
    script.textContent = code;
    if (delayed) {
      script.removeAttribute("defer");
      script.removeAttribute("async");
      body.appendChild(script);
    }
  }

  // Inline media and image references.
  const mediaElements = documentNode.querySelectorAll(
    'img[src], source[src], audio[src], video[src], track[src], input[type="image"][src]',
  );
  for (const element of Array.from(mediaElements)) {
    const src = element.getAttribute("src");
    if (!src) {
      continue;
    }
    const local = resolveLocalFile(src, entryPath, context);
    const dataUrl = local ? getDataUrl(local, context) : null;
    if (dataUrl) {
      element.setAttribute("src", dataUrl);
    }
  }
  for (const element of Array.from(documentNode.querySelectorAll("video[poster]"))) {
    const poster = element.getAttribute("poster");
    if (!poster) {
      continue;
    }
    const local = resolveLocalFile(poster, entryPath, context);
    const dataUrl = local ? getDataUrl(local, context) : null;
    if (dataUrl) {
      element.setAttribute("poster", dataUrl);
    }
  }
  for (const element of Array.from(
    documentNode.querySelectorAll("img[srcset], source[srcset]"),
  )) {
    const srcset = element.getAttribute("srcset");
    if (srcset) {
      element.setAttribute("srcset", rewriteSrcset(srcset, context));
    }
  }

  // The runtime owns the resource policy. Tool-provided CSP meta tags were
  // removed above; remove refresh navigations when network access is not declared.
  if (!manifest.permissions.includes("network")) {
    for (const meta of Array.from(documentNode.querySelectorAll('meta[http-equiv="refresh"]'))) {
      meta.remove();
    }
  }

  const charsetMeta = documentNode.createElement("meta");
  charsetMeta.setAttribute("charset", "utf-8");
  const cspMeta = manifest.permissions.includes("network")
    ? null
    : createCspMeta(documentNode);
  const bridge = documentNode.createElement("script");
  bridge.setAttribute("data-alp0-runtime", "bridge");
  bridge.textContent = bridgeScript(entryPath);

  const firstHeadChild = head.firstChild;
  head.insertBefore(charsetMeta, firstHeadChild);
  let anchor: ChildNode | null = charsetMeta.nextSibling;
  if (cspMeta) {
    head.insertBefore(cspMeta, anchor);
    anchor = cspMeta.nextSibling;
  }
  head.insertBefore(bridge, anchor);

  return {
    html: `<!doctype html>\n${documentNode.documentElement.outerHTML}`,
    warnings: [...context.warnings],
  };
}
