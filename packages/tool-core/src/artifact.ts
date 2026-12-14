import { unzipSync, zipSync } from "fflate";
import { embedManifestInHtml, extractManifestFromHtml } from "./html-manifest";
import {
  assertToolManifest,
  validateToolManifest,
  type ToolFormat,
  type ToolIssue,
  type ToolManifest,
} from "./manifest";
import { MAX_TOOL_PATH_LENGTH, isSafeToolPath, normalizeArchiveEntryName } from "./paths";
import { artifactFileName } from "./release";

export const TOOL_ARTIFACT_LIMITS = {
  maxArchiveBytes: 64 * 1024 * 1024,
  maxHtmlBytes: 32 * 1024 * 1024,
  maxUncompressedBytes: 192 * 1024 * 1024,
  maxFiles: 3000,
} as const;

export class ToolPackageError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ToolPackageError";
  }
}

export interface ToolArtifactReadResult {
  format: ToolFormat;
  fileName: string;
  /** Extracted files (ZIP: includes the embedded `tool.json`; HTML: the entry file). */
  files: Record<string, Uint8Array>;
  /** Suggested HTML entry path for review/install. */
  entry: string;
  /** HTML candidates that can be selected as entry when importing a ZIP. */
  entryOptions: string[];
  manifestPresent: boolean;
  embeddedManifest: ToolManifest | null;
  rawManifest: unknown | null;
  issues: ToolIssue[];
  warnings: string[];
}

const textEncoder = new TextEncoder();
const textDecoder = new TextDecoder();

function decodeText(bytes: Uint8Array): string {
  return textDecoder.decode(bytes);
}

function encodeText(text: string): Uint8Array {
  return textEncoder.encode(text);
}

function totalBytes(files: Record<string, Uint8Array>): number {
  return Object.values(files).reduce((sum, file) => sum + file.byteLength, 0);
}

function readManifestObject(
  bytes: Uint8Array,
): { raw: unknown | null; issues: ToolIssue[] } {
  let raw: unknown;
  try {
    raw = JSON.parse(decodeText(bytes)) as unknown;
  } catch {
    return { raw: null, issues: [{ path: "", message: "tool.json 不是合法的 JSON" }] };
  }
  const validation = validateToolManifest(raw);
  if (!validation.ok) {
    return { raw, issues: validation.issues };
  }
  return { raw, issues: [] };
}

function entrySort(left: string, right: string): number {
  if (left === "index.html") return -1;
  if (right === "index.html") return 1;
  return left.localeCompare(right);
}

function extractZip(
  bytes: Uint8Array,
): { files: Record<string, Uint8Array>; warnings: string[] } {
  const seen = new Set<string>();
  let fileCount = 0;
  let declaredBytes = 0;
  let failure: string | null = null;

  let raw: Record<string, Uint8Array>;
  try {
    raw = unzipSync(bytes, {
      filter(file) {
        if (failure) return false;
        if (file.name.endsWith("/")) return false;
        const normalized = normalizeArchiveEntryName(file.name);
        if (!normalized) {
          failure = `ZIP 内包含不安全的路径：${file.name}`;
          return false;
        }
        if (seen.has(normalized)) {
          failure = `ZIP 内存在重复的文件路径：${normalized}`;
          return false;
        }
        fileCount += 1;
        if (fileCount > TOOL_ARTIFACT_LIMITS.maxFiles) {
          failure = `ZIP 内文件数量超过限制（${TOOL_ARTIFACT_LIMITS.maxFiles}）`;
          return false;
        }
        if (
          file.originalSize > TOOL_ARTIFACT_LIMITS.maxUncompressedBytes ||
          declaredBytes + file.originalSize > TOOL_ARTIFACT_LIMITS.maxUncompressedBytes
        ) {
          failure = "ZIP 解压后的体积超过限制";
          return false;
        }
        declaredBytes += file.originalSize;
        seen.add(normalized);
        return true;
      },
    });
  } catch {
    throw new ToolPackageError("无法解析 ZIP 文件，压缩包可能已损坏或已加密。");
  }
  if (failure) {
    throw new ToolPackageError(failure);
  }

  let files: Record<string, Uint8Array> = {};
  let extractedBytes = 0;
  for (const [originalName, content] of Object.entries(raw)) {
    const normalized = normalizeArchiveEntryName(originalName);
    if (!normalized) {
      throw new ToolPackageError(`ZIP 内包含不安全的路径：${originalName}`);
    }
    if (normalized.length > MAX_TOOL_PATH_LENGTH) {
      throw new ToolPackageError("ZIP 内存在过长的文件路径");
    }
    extractedBytes += content.byteLength;
    if (extractedBytes > TOOL_ARTIFACT_LIMITS.maxUncompressedBytes) {
      throw new ToolPackageError("ZIP 解压后的体积超过限制");
    }
    files[normalized] = content;
  }
  if (Object.keys(files).length === 0) {
    throw new ToolPackageError("ZIP 压缩包是空的");
  }

  const warnings: string[] = [];
  if (!files["tool.json"]) {
    const rootFiles = Object.keys(files).filter((name) => !name.includes("/"));
    const firstSegments = new Set(
      Object.keys(files)
        .filter((name) => name.includes("/"))
        .map((name) => name.slice(0, name.indexOf("/"))),
    );
    if (rootFiles.length === 0 && firstSegments.size === 1) {
      const prefix = `${[...firstSegments][0]!}/`;
      const unwrapped: Record<string, Uint8Array> = {};
      for (const [name, content] of Object.entries(files)) {
        unwrapped[name.slice(prefix.length)] = content;
      }
      files = unwrapped;
      warnings.push(`已自动展开 ZIP 的顶层目录“${prefix.slice(0, -1)}”。`);
    }
  }

  return { files, warnings };
}

function inspectZip(fileName: string, bytes: Uint8Array): ToolArtifactReadResult {
  const { files, warnings } = extractZip(bytes);
  const issues: ToolIssue[] = [];
  const toolJson = files["tool.json"];
  let rawManifest: unknown | null = null;
  let embeddedManifest: ToolManifest | null = null;

  if (toolJson) {
    const read = readManifestObject(toolJson);
    rawManifest = read.raw;
    issues.push(...read.issues);
    if (read.issues.length === 0) {
      const validation = validateToolManifest(read.raw);
      if (validation.ok) {
        embeddedManifest = validation.manifest;
      }
    }
  }

  const entryOptions = Object.keys(files)
    .filter((name) => name.endsWith(".html"))
    .sort(entrySort);

  let entry = "index.html" in files ? "index.html" : (entryOptions[0] ?? "");
  if (embeddedManifest) {
    if (embeddedManifest.format !== "zip") {
      issues.push({
        path: "format",
        message: "元数据声明为 html，但当前导入的是 ZIP 工具包",
      });
    }
    if (Object.hasOwn(files, embeddedManifest.entry)) {
      entry = embeddedManifest.entry;
    } else {
      issues.push({
        path: "entry",
        message: `入口文件 ${embeddedManifest.entry} 不存在于 ZIP 中`,
      });
    }
  }

  if (!entry) {
    issues.push({
      path: "entry",
      message: "ZIP 中没有可作为入口的 .html 文件",
    });
  }

  return {
    format: "zip",
    fileName,
    files,
    entry,
    entryOptions,
    manifestPresent: Boolean(toolJson),
    embeddedManifest,
    rawManifest,
    issues,
    warnings,
  };
}

function inspectHtml(fileName: string, bytes: Uint8Array): ToolArtifactReadResult {
  const html = decodeText(bytes);
  const extraction = extractManifestFromHtml(html);
  const issues: ToolIssue[] = [];
  let rawManifest: unknown | null = null;
  let embeddedManifest: ToolManifest | null = null;

  if (extraction.present) {
    if (extraction.error) {
      issues.push({ path: "", message: extraction.error });
    } else {
      rawManifest = extraction.value;
      const validation = validateToolManifest(extraction.value);
      if (!validation.ok) {
        issues.push(...validation.issues);
      } else {
        embeddedManifest = validation.manifest;
        if (embeddedManifest.format !== "html") {
          issues.push({
            path: "format",
            message: "元数据声明为 zip，但当前导入的是单个 HTML 文件",
          });
        }
      }
    }
  }

  const entry =
    embeddedManifest && embeddedManifest.format === "html" ? embeddedManifest.entry : "index.html";

  return {
    format: "html",
    fileName,
    files: { [entry]: bytes },
    entry,
    entryOptions: [entry],
    manifestPresent: extraction.present,
    embeddedManifest,
    rawManifest,
    issues,
    warnings: [],
  };
}

/**
 * Reads a ZIP or single-file HTML tool. Format errors that make the archive
 * unreadable throw {@link ToolPackageError}; metadata problems are reported in
 * `issues` so that an import dialog can let the author fix them.
 */
export function inspectToolArtifact(
  format: ToolFormat,
  bytes: Uint8Array,
  fileName: string,
): ToolArtifactReadResult {
  if (format === "html") {
    if (bytes.byteLength > TOOL_ARTIFACT_LIMITS.maxHtmlBytes) {
      throw new ToolPackageError("HTML 文件体积超过限制");
    }
    return inspectHtml(fileName, bytes);
  }
  if (bytes.byteLength > TOOL_ARTIFACT_LIMITS.maxArchiveBytes) {
    throw new ToolPackageError("ZIP 文件体积超过限制");
  }
  return inspectZip(fileName, bytes);
}

export interface BuiltToolArtifact {
  fileName: string;
  manifest: ToolManifest;
  manifestJson: string;
  bytes: Uint8Array;
}

export function serializeManifestJson(manifest: ToolManifest): string {
  return `${JSON.stringify(manifest, null, 2)}\n`;
}

/**
 * Builds the canonical release artifact:
 * - `zip`: every runtime file plus a normalized root `tool.json`;
 * - `html`: exactly one self-contained HTML entry file with embedded metadata.
 */
export function buildToolArtifact(
  input: unknown,
  inputFiles: Record<string, Uint8Array>,
): BuiltToolArtifact {
  const manifest = assertToolManifest(input);
  const files: Record<string, Uint8Array> = {};

  for (const [path, content] of Object.entries(inputFiles)) {
    if (path === "tool.json" && manifest.format === "zip") {
      continue;
    }
    if (!isSafeToolPath(path)) {
      throw new ToolPackageError(`工具包内存在不安全的路径：${path}`);
    }
    if (!(content instanceof Uint8Array)) {
      throw new ToolPackageError(`文件内容不是二进制数据：${path}`);
    }
    files[path] = content;
  }

  if (totalBytes(files) > TOOL_ARTIFACT_LIMITS.maxUncompressedBytes) {
    throw new ToolPackageError("工具包内文件总大小超过限制");
  }

  if (manifest.format === "html") {
    const keys = Object.keys(files);
    if (keys.length !== 1 || keys[0] !== manifest.entry) {
      throw new ToolPackageError("format 为 html 的工具只能包含入口 HTML 文件");
    }
    const html = decodeText(files[manifest.entry]!);
    return {
      fileName: artifactFileName(manifest),
      manifest,
      manifestJson: serializeManifestJson(manifest),
      bytes: encodeText(embedManifestInHtml(html, manifest)),
    };
  }

  if (!Object.hasOwn(files, manifest.entry)) {
    throw new ToolPackageError(`入口文件 ${manifest.entry} 不存在`);
  }
  if (Object.keys(files).length > TOOL_ARTIFACT_LIMITS.maxFiles) {
    throw new ToolPackageError(`工具包内文件数量超过限制（${TOOL_ARTIFACT_LIMITS.maxFiles}）`);
  }
  const manifestJson = serializeManifestJson(manifest);
  const zippable: Record<string, Uint8Array> = { "tool.json": encodeText(manifestJson) };
  for (const path of Object.keys(files).sort()) {
    zippable[path] = files[path]!;
  }
  return {
    fileName: artifactFileName(manifest),
    manifest,
    manifestJson,
    bytes: zipSync(zippable, { level: 6 }),
  };
}

/**
 * Produces the exact file map that should be stored and served. It also
 * re-normalizes embedded metadata after user edits or catalog updates.
 */
export function prepareRuntimeFiles(
  manifestInput: unknown,
  files: Record<string, Uint8Array>,
): Record<string, Uint8Array> {
  const manifest = assertToolManifest(manifestInput);
  const manifestJson = serializeManifestJson(manifest);
  if (manifest.format === "html") {
    const entryBytes = files[manifest.entry];
    if (!entryBytes) {
      throw new ToolPackageError(`入口文件 ${manifest.entry} 不存在`);
    }
    return {
      [manifest.entry]: encodeText(embedManifestInHtml(decodeText(entryBytes), manifest)),
    };
  }
  if (!Object.hasOwn(files, manifest.entry)) {
    throw new ToolPackageError(`入口文件 ${manifest.entry} 不存在`);
  }
  const result: Record<string, Uint8Array> = {};
  for (const [path, content] of Object.entries(files)) {
    if (path === "tool.json") continue;
    if (!isSafeToolPath(path)) {
      throw new ToolPackageError(`工具包内存在不安全的路径：${path}`);
    }
    result[path] = content;
  }
  result["tool.json"] = encodeText(manifestJson);
  return result;
}
