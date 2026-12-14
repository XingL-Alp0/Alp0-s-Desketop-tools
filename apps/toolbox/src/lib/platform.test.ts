// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  assertToolManifest,
  buildToolArtifact,
  toolReleaseTag,
  type ToolRelease,
} from "@alp0/tool-core";
import { downloadReleaseArtifact } from "./file-import";
import {
  deleteDesktopToolData,
  fetchReleaseAssetBytes,
  hasNativeToolRuntime,
  isDesktopRuntime,
  mountDesktopTool,
  nativeToolRuntimeUrl,
} from "./platform";
import { runtimeSandbox } from "./runtime";

afterEach(() => {
  Reflect.deleteProperty(window, "alp0Desktop");
  vi.unstubAllGlobals();
});

describe("release asset platform bridge", () => {
  it("uses the desktop bridge and reads Uint8Array data", async () => {
    const downloadBytes = vi.fn(async () => new Uint8Array([1, 2, 3]));
    window.alp0Desktop = { downloadBytes };

    expect(isDesktopRuntime()).toBe(true);
    const bytes = await fetchReleaseAssetBytes("https://github.com/owner/repo/releases/download/v1/tool.zip");

    expect(Array.from(bytes)).toEqual([1, 2, 3]);
    expect(downloadBytes).toHaveBeenCalledWith(
      "https://github.com/owner/repo/releases/download/v1/tool.zip",
    );
  });

  it("normalizes the other IPC binary representations", async () => {
    window.alp0Desktop = {
      downloadBytes: async () => new Uint8Array([4, 5, 6]).buffer,
    };
    expect(Array.from(await fetchReleaseAssetBytes("https://github.com/a/b/releases/download/x/y"))).toEqual([
      4, 5, 6,
    ]);

    window.alp0Desktop = {
      downloadBytes: async () => ({ data: [7, 8, 9] }),
    };
    expect(Array.from(await fetchReleaseAssetBytes("https://github.com/a/b/releases/download/x/y"))).toEqual([
      7, 8, 9,
    ]);
  });

  it("propagates desktop bridge failures with their message", async () => {
    window.alp0Desktop = {
      downloadBytes: async () => {
        throw new Error("主进程下载失败");
      },
    };
    await expect(fetchReleaseAssetBytes("https://github.com/a/b/releases/download/x/y")).rejects.toThrow(
      "主进程下载失败",
    );
  });

  it("falls back to browser fetch and explains the CORS limitation", async () => {
    const fetchMock = vi.fn(async () => ({
      ok: true,
      status: 200,
      arrayBuffer: async () => new Uint8Array([10, 11]).buffer,
    }));
    vi.stubGlobal("fetch", fetchMock);

    expect(isDesktopRuntime()).toBe(false);
    expect(
      Array.from(await fetchReleaseAssetBytes("https://github.com/a/b/releases/download/x/y")),
    ).toEqual([10, 11]);

    vi.stubGlobal("fetch", vi.fn(async () => {
      throw new TypeError("Failed to fetch");
    }));
    await expect(
      fetchReleaseAssetBytes("https://github.com/a/b/releases/download/x/y"),
    ).rejects.toThrow("浏览器模式无法下载 GitHub Release 资源");
  });

  it("installs a verified release package using the desktop download bridge", async () => {
    const encoder = new TextEncoder();
    const manifest = assertToolManifest({
      schemaVersion: 1,
      id: "bridge-tool",
      name: "Bridge Tool",
      version: "1.0.0",
      format: "zip",
      category: "utility",
      tags: ["test"],
      summary: "Bridge test tool.",
      author: "Tester",
      license: "MIT",
      entry: "index.html",
      minToolboxVersion: "0.1.0",
      permissions: [],
    });
    const built = buildToolArtifact(manifest, {
      "index.html": encoder.encode("<!doctype html><html><body>Bridge</body></html>"),
      "data.json": encoder.encode('{"value":42}'),
    });
    const release: ToolRelease = {
      manifest,
      releaseTag: toolReleaseTag(manifest),
      releaseName: "Bridge Tool v1.0.0",
      releaseUrl: "https://github.com/example/repo/releases/tag/test",
      publishedAt: "2026-01-01T00:00:00Z",
      prerelease: false,
      artifact: {
        name: built.fileName,
        url: `https://github.com/example/repo/releases/download/${toolReleaseTag(manifest)}/${built.fileName}`,
        size: built.bytes.byteLength,
      },
      manifestAsset: null,
    };
    window.alp0Desktop = {
      downloadBytes: async () => built.bytes,
    };

    const downloaded = await downloadReleaseArtifact(release);
    expect(downloaded.manifest).toEqual(manifest);
    expect(downloaded.files["index.html"]).toBeInstanceOf(Uint8Array);
    expect(new TextDecoder().decode(downloaded.files["data.json"])).toBe('{"value":42}');
    expect(downloaded.files["tool.json"]).toBeInstanceOf(Uint8Array);
  });
});

describe("native tool origin", () => {
  it("creates a stable per-tool origin and encodes entry paths", () => {
    expect(nativeToolRuntimeUrl("demo-tool", "app/index.html")).toBe(
      "app://tool-demo-tool.alp0tool/app/index.html",
    );
    expect(nativeToolRuntimeUrl("demo-tool", "pages/my tool.html")).toBe(
      "app://tool-demo-tool.alp0tool/pages/my%20tool.html",
    );
  });

  it("mounts files and permissions through the desktop bridge", async () => {
    const mountTool = vi.fn(async () => true);
    window.alp0Desktop = {
      downloadBytes: async () => new Uint8Array(),
      mountTool,
    };
    expect(hasNativeToolRuntime()).toBe(true);

    const index = new Uint8Array([1, 2, 3]);
    await mountDesktopTool(
      "demo-tool",
      { entry: "index.html", permissions: ["network", "downloads"] },
      { "index.html": index },
    );
    expect(mountTool).toHaveBeenCalledWith({
      id: "demo-tool",
      entry: "index.html",
      permissions: ["network", "downloads"],
      files: [{ path: "index.html", data: index }],
    });
  });

  it("deletes desktop tool data and is a no-op in browser preview", async () => {
    await expect(deleteDesktopToolData("demo-tool")).resolves.toBeUndefined();

    const deleteTool = vi.fn(async () => true);
    window.alp0Desktop = {
      downloadBytes: async () => new Uint8Array(),
      deleteTool,
    };
    await deleteDesktopToolData("demo-tool");
    expect(deleteTool).toHaveBeenCalledWith("demo-tool");
  });

  it("only grants allow-same-origin for the isolated desktop origin", () => {
    expect(runtimeSandbox([], false)).not.toContain("allow-same-origin");
    expect(runtimeSandbox([], true)).toContain("allow-same-origin");
    expect(runtimeSandbox(["downloads"], true)).toContain("allow-downloads");
  });
});
