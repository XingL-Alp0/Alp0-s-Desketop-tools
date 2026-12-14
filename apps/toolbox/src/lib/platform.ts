import type { ToolManifest } from "@alp0/tool-core";
import { errorMessage } from "./errors";

export interface ToolMountFile {
  path: string;
  data: Uint8Array;
}

export interface ToolMountPayload {
  id: string;
  entry: string;
  permissions: string[];
  files: ToolMountFile[];
}

interface DesktopBridge {
  downloadBytes(url: string): Promise<unknown>;
  mountTool?(payload: ToolMountPayload): Promise<unknown>;
  deleteTool?(toolId: string): Promise<unknown>;
}

declare global {
  interface Window {
    alp0Desktop?: DesktopBridge;
  }
}

export function isDesktopRuntime(): boolean {
  return typeof window !== "undefined" && Boolean(window.alp0Desktop);
}

export function hasNativeToolRuntime(): boolean {
  return typeof window !== "undefined" && typeof window.alp0Desktop?.mountTool === "function";
}

/**
 * Each tool gets a stable origin of its own. The Electron protocol handler
 * serves package files from this origin, and Chromium gives it real Web Storage
 * and IndexedDB while keeping it cross-origin from the toolbox application.
 * The host format must stay in sync with apps/desktop/main.cjs.
 */
export function nativeToolRuntimeUrl(toolId: string, entry: string): string {
  const encodedEntry = entry
    .split("/")
    .map((segment) => encodeURIComponent(segment))
    .join("/");
  return `app://tool-${toolId}.alp0tool/${encodedEntry}`;
}

export async function mountDesktopTool(
  toolId: string,
  manifest: Pick<ToolManifest, "entry" | "permissions">,
  files: Record<string, Uint8Array>,
): Promise<void> {
  const bridge = typeof window !== "undefined" ? window.alp0Desktop : undefined;
  if (!bridge?.mountTool) {
    throw new Error("当前桌面版不支持原生工具运行时，请更新应用。");
  }
  try {
    await bridge.mountTool({
      id: toolId,
      entry: manifest.entry,
      permissions: [...manifest.permissions],
      files: Object.entries(files).map(([path, data]) => ({ path, data })),
    });
  } catch (error) {
    throw new Error(errorMessage(error));
  }
}

/**
 * Removes the mounted package and clears the tool's own origin storage. A no-op
 * in the browser preview, where no native tool runtime exists.
 */
export async function deleteDesktopToolData(toolId: string): Promise<void> {
  const bridge = typeof window !== "undefined" ? window.alp0Desktop : undefined;
  if (!bridge?.deleteTool) {
    return;
  }
  try {
    await bridge.deleteTool(toolId);
  } catch (error) {
    throw new Error(errorMessage(error));
  }
}

function normalizeBinary(value: unknown): Uint8Array {
  if (value instanceof Uint8Array) {
    return value;
  }
  if (value instanceof ArrayBuffer) {
    return new Uint8Array(value);
  }
  if (ArrayBuffer.isView(value)) {
    return new Uint8Array(value.buffer, value.byteOffset, value.byteLength);
  }
  if (Array.isArray(value)) {
    return Uint8Array.from(value as number[]);
  }
  if (
    value &&
    typeof value === "object" &&
    "data" in value &&
    Array.isArray((value as { data?: unknown }).data)
  ) {
    return Uint8Array.from((value as { data: number[] }).data);
  }
  throw new Error("桌面下载桥返回了无法识别的数据格式。");
}

/**
 * Downloads a release artifact. In Electron the top-level preload exposes
 * window.alp0Desktop, whose IPC handler uses the browser-process network stack
 * (no renderer CORS restrictions). In a plain browser, GitHub's release asset
 * endpoints do not send CORS headers, so a browser-only build cannot install
 * Release assets; local import still works.
 */
export async function fetchReleaseAssetBytes(url: string): Promise<Uint8Array> {
  if (typeof window !== "undefined" && window.alp0Desktop) {
    try {
      return normalizeBinary(await window.alp0Desktop.downloadBytes(url));
    } catch (error) {
      throw new Error(errorMessage(error));
    }
  }

  let response: Response;
  try {
    response = await fetch(url, { redirect: "follow" });
  } catch {
    throw new Error(
      "浏览器模式无法下载 GitHub Release 资源：GitHub 不提供跨域下载响应头。请使用桌面版（pnpm desktop），或通过「导入」安装本地 ZIP / HTML。",
    );
  }
  if (!response.ok) {
    throw new Error(
      response.status === 404
        ? "Release 资源不存在，可能已被作者删除或替换。"
        : `下载工具资源失败（HTTP ${response.status}）。`,
    );
  }
  return new Uint8Array(await response.arrayBuffer());
}
