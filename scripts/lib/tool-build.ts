import { mkdir, readFile, readdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  ToolPackageError,
  ToolSpecError,
  buildToolArtifact,
  inspectToolArtifact,
  manifestIdentityMatches,
  validateToolManifest,
  type BuiltToolArtifact,
  type ToolManifest,
} from "@alp0/tool-core";

export const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
export const TOOLS_ROOT = path.join(REPO_ROOT, "tools");
export const DIST_TOOLS_ROOT = path.join(REPO_ROOT, "dist", "tools");

const IGNORED_FILE_NAMES = new Set([".DS_Store", "Thumbs.db", "desktop.ini", ".gitkeep"]);
const IGNORED_DIRECTORY_NAMES = new Set([".git", ".hg", ".svn", "node_modules"]);

export class ToolBuildError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ToolBuildError";
  }
}

export interface BuiltSourceTool {
  directoryName: string;
  directoryPath: string;
  manifest: ToolManifest;
  artifact: BuiltToolArtifact;
}

function toPosixPath(relativePath: string): string {
  return relativePath.split(path.sep).join("/");
}

async function collectSourceFiles(
  directory: string,
  relativeDirectory = "",
): Promise<Record<string, Uint8Array>> {
  const entries = await readdir(path.join(directory, relativeDirectory), { withFileTypes: true });
  const files: Record<string, Uint8Array> = {};
  for (const entry of entries.sort((left, right) => left.name.localeCompare(right.name))) {
    const relativePath = relativeDirectory ? path.join(relativeDirectory, entry.name) : entry.name;
    if (entry.isDirectory()) {
      if (IGNORED_DIRECTORY_NAMES.has(entry.name)) continue;
      Object.assign(files, await collectSourceFiles(directory, relativePath));
      continue;
    }
    if (!entry.isFile()) {
      throw new ToolBuildError(`工具源目录不支持符号链接或特殊文件：${toPosixPath(relativePath)}`);
    }
    if (IGNORED_FILE_NAMES.has(entry.name)) continue;
    files[toPosixPath(relativePath)] = new Uint8Array(
      await readFile(path.join(directory, relativePath)),
    );
  }
  return files;
}

export async function listSourceToolDirectories(toolsRoot = TOOLS_ROOT): Promise<string[]> {
  let entries;
  try {
    entries = await readdir(toolsRoot, { withFileTypes: true });
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") {
      return [];
    }
    throw error;
  }
  return entries
    .filter(
      (entry) =>
        entry.isDirectory() && !entry.name.startsWith(".") && !entry.name.startsWith("_"),
    )
    .map((entry) => entry.name)
    .sort((left, right) => left.localeCompare(right));
}

export async function buildSourceTool(
  directoryName: string,
  toolsRoot = TOOLS_ROOT,
): Promise<BuiltSourceTool> {
  const directoryPath = path.join(toolsRoot, directoryName);
  const manifestPath = path.join(directoryPath, "tool.json");

  let manifestText: string;
  try {
    manifestText = await readFile(manifestPath, "utf8");
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") {
      throw new ToolBuildError(`缺少 tool.json：${toPosixPath(path.relative(REPO_ROOT, manifestPath))}`);
    }
    throw error;
  }

  let rawManifest: unknown;
  try {
    rawManifest = JSON.parse(manifestText) as unknown;
  } catch {
    throw new ToolBuildError("tool.json 不是合法的 JSON");
  }
  const validation = validateToolManifest(rawManifest);
  if (!validation.ok) {
    throw new ToolBuildError(new ToolSpecError(validation.issues).message);
  }
  const manifest = validation.manifest;
  if (manifest.id !== directoryName) {
    throw new ToolBuildError(
      `目录名 ${directoryName} 与 manifest.id ${manifest.id} 不一致；请使用 tools/${manifest.id}/`,
    );
  }

  let files: Record<string, Uint8Array>;
  try {
    files = await collectSourceFiles(directoryPath);
  } catch (error) {
    if (error instanceof ToolBuildError) throw error;
    throw new ToolBuildError(
      `读取工具源文件失败：${error instanceof Error ? error.message : String(error)}`,
    );
  }
  delete files["tool.json"];

  let artifact: BuiltToolArtifact;
  try {
    artifact = buildToolArtifact(manifest, files);
  } catch (error) {
    if (error instanceof ToolPackageError || error instanceof ToolSpecError) {
      throw new ToolBuildError(error.message);
    }
    throw error;
  }

  const inspection = inspectToolArtifact(manifest.format, artifact.bytes, artifact.fileName);
  if (
    inspection.issues.length > 0 ||
    !inspection.embeddedManifest ||
    !manifestIdentityMatches(inspection.embeddedManifest, manifest)
  ) {
    throw new ToolBuildError(
      `构建产物自检失败：${inspection.issues.map((issue) => issue.message).join("；") || "元数据不一致"}`,
    );
  }

  return { directoryName, directoryPath, manifest, artifact };
}

export async function writeBuiltTool(
  tool: BuiltSourceTool,
  outDir = DIST_TOOLS_ROOT,
): Promise<{ artifactPath: string; manifestPath: string }> {
  await mkdir(outDir, { recursive: true });
  const artifactPath = path.join(outDir, tool.artifact.fileName);
  const manifestPath = path.join(outDir, tool.artifact.fileName.replace(/\.(zip|html)$/, ".tool.json"));
  await writeFile(artifactPath, tool.artifact.bytes);
  await writeFile(manifestPath, tool.artifact.manifestJson, "utf8");
  return { artifactPath, manifestPath };
}
