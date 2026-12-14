import { errorMessage } from "./errors";

interface DesktopBridge {
  downloadBytes(url: string): Promise<unknown>;
}

declare global {
  interface Window {
    alp0Desktop?: DesktopBridge;
  }
}

export function isDesktopRuntime(): boolean {
  return typeof window !== "undefined" && Boolean(window.alp0Desktop);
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
