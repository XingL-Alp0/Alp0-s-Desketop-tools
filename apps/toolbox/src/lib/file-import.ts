import {
  TOOLBOX_VERSION,
  TOOL_ARTIFACT_LIMITS,
  inspectToolArtifact,
  isCompatibleWithToolbox,
  manifestIdentityMatches,
  prepareRuntimeFiles,
  type ToolArtifactReadResult,
  type ToolFormat,
  type ToolManifest,
  type ToolRelease,
} from "@alp0/tool-core";
import { fetchReleaseAssetBytes } from "./platform";

export interface ImportedArtifact {
  format: ToolFormat;
  fileName: string;
  bytes: Uint8Array;
  inspection: ToolArtifactReadResult;
}

export function toolFormatFromFileName(fileName: string): ToolFormat | null {
  const lower = fileName.toLowerCase();
  if (lower.endsWith(".zip")) return "zip";
  if (lower.endsWith(".html") || lower.endsWith(".htm")) return "html";
  return null;
}

export async function readImportedFile(file: File): Promise<ImportedArtifact> {
  const format = toolFormatFromFileName(file.name);
  if (!format) {
    throw new Error("仅支持导入 .zip、.html 或 .htm 文件。");
  }
  const maxBytes =
    format === "html"
      ? TOOL_ARTIFACT_LIMITS.maxHtmlBytes
      : TOOL_ARTIFACT_LIMITS.maxArchiveBytes;
  if (file.size > maxBytes) {
    throw new Error(
      format === "html" ? "HTML 文件体积超过限制。" : "ZIP 文件体积超过限制。",
    );
  }

  let buffer: ArrayBuffer;
  try {
    buffer = await file.arrayBuffer();
  } catch {
    throw new Error("读取文件失败，请重试。");
  }
  const bytes = new Uint8Array(buffer);
  const inspection = inspectToolArtifact(format, bytes, file.name);
  return { format, fileName: file.name, bytes, inspection };
}

export interface DownloadedRelease {
  manifest: ToolManifest;
  files: Record<string, Uint8Array>;
}

/**
 * Downloads a release artifact and verifies that the package metadata matches
 * the release catalog entry before anything is written to IndexedDB.
 */
export async function downloadReleaseArtifact(release: ToolRelease): Promise<DownloadedRelease> {
  const expected = release.manifest;
  if (!isCompatibleWithToolbox(expected.minToolboxVersion, TOOLBOX_VERSION)) {
    throw new Error(`该工具需要工具箱 v${expected.minToolboxVersion} 或更高版本。`);
  }
  const limit =
    expected.format === "html"
      ? TOOL_ARTIFACT_LIMITS.maxHtmlBytes
      : TOOL_ARTIFACT_LIMITS.maxArchiveBytes;
  if (release.artifact.size > limit) {
    throw new Error("Release 资源体积超过限制。");
  }

  const bytes = await fetchReleaseAssetBytes(release.artifact.url);
  if (bytes.byteLength > limit) {
    throw new Error("Release 资源体积超过限制。");
  }
  const inspection = inspectToolArtifact(expected.format, bytes, release.artifact.name);
  if (
    inspection.issues.length > 0 ||
    !inspection.embeddedManifest ||
    !manifestIdentityMatches(inspection.embeddedManifest, expected)
  ) {
    throw new Error("Release 中的工具包与发布元数据不一致，可能已损坏或被替换。");
  }
  return {
    manifest: expected,
    files: prepareRuntimeFiles(expected, inspection.files),
  };
}
