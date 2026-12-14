import { describe, expect, it } from "vitest";
import { assertToolManifest } from "@alp0/tool-core";
import { countCategories } from "./category-filter";
import {
  formatBytes,
  formatDate,
  formatRelativeTime,
  formatToolFormat,
} from "./format";
import { parseHash, routeToHash } from "../hooks/useHashRoute";
import { mimeTypeForPath } from "./mime";
import { manifestMatchesQuery } from "./search";

describe("display and route helpers", () => {
  it("formats byte sizes", () => {
    expect(formatBytes(0)).toBe("0 B");
    expect(formatBytes(1023)).toBe("1023 B");
    expect(formatBytes(1024)).toBe("1.00 KB");
    expect(formatBytes(10 * 1024)).toBe("10.0 KB");
    expect(formatBytes(100 * 1024)).toBe("100 KB");
    expect(formatBytes(1024 * 1024)).toBe("1.00 MB");
    expect(formatBytes(-1)).toBe("—");
  });

  it("formats dates and relative times safely", () => {
    const now = Date.parse("2026-02-20T12:00:00Z");
    expect(formatRelativeTime(null, now)).toBe("尚未同步");
    expect(formatRelativeTime("not-a-date", now)).toBe("尚未同步");
    expect(formatRelativeTime("2026-02-20T11:59:50Z", now)).toBe("刚刚");
    expect(formatRelativeTime("2026-02-20T11:55:00Z", now)).toBe("5 分钟前");
    expect(formatRelativeTime("2026-02-20T10:00:00Z", now)).toBe("2 小时前");
    expect(formatRelativeTime("2026-02-17T12:00:00Z", now)).toBe("3 天前");
    expect(formatDate("not-a-date")).toBe("—");
    expect(formatDate("2026-01-15T08:00:00Z")).toContain("2026");
    expect(formatToolFormat("zip")).toBe("ZIP 工具包");
    expect(formatToolFormat("html")).toBe("单文件 HTML");
  });

  it("parses and serializes hash routes", () => {
    expect(parseHash("")).toEqual({ page: "installed", toolId: null });
    expect(parseHash("#/discover")).toEqual({ page: "discover", toolId: null });
    expect(parseHash("#/settings/")).toEqual({ page: "settings", toolId: null });
    expect(parseHash("#/tool/json-formatter")).toEqual({
      page: "tool",
      toolId: "json-formatter",
    });
    expect(parseHash("#/tool/")).toEqual({ page: "installed", toolId: null });
    expect(parseHash("#/unknown")).toEqual({ page: "installed", toolId: null });
    expect(routeToHash({ page: "tool", toolId: "a b" })).toBe("#/tool/a%20b");
    expect(routeToHash({ page: "discover", toolId: null })).toBe("#/discover");
  });

  it("counts categories including all", () => {
    expect(countCategories([])).toMatchObject({ all: 0, developer: 0, utility: 0 });
    expect(
      countCategories(["developer", "developer", "text", "other"]),
    ).toMatchObject({ all: 4, developer: 2, text: 1, other: 1, utility: 0 });
  });

  it("maps MIME types", () => {
    expect(mimeTypeForPath("index.html")).toBe("text/html;charset=utf-8");
    expect(mimeTypeForPath("module.WASM")).toBe("application/wasm");
    expect(mimeTypeForPath("font.woff2")).toBe("font/woff2");
    expect(mimeTypeForPath("data.unknown")).toBe("application/octet-stream");
    expect(mimeTypeForPath("no-extension")).toBe("application/octet-stream");
  });

  it("searches manifest text, tags and category labels", () => {
    const manifest = assertToolManifest({
      schemaVersion: 1,
      id: "json-formatter",
      name: "JSON 格式化",
      version: "1.0.0",
      format: "html",
      category: "developer",
      tags: ["json", "formatter"],
      summary: "格式化并压缩 JSON。",
      author: "Alp0",
      license: "MIT",
      entry: "index.html",
      permissions: [],
      minToolboxVersion: "0.1.0",
    });
    expect(manifestMatchesQuery(manifest, "")).toBe(true);
    expect(manifestMatchesQuery(manifest, "JSON")).toBe(true);
    expect(manifestMatchesQuery(manifest, "开发工具")).toBe(true);
    expect(manifestMatchesQuery(manifest, "json formatter")).toBe(true);
    expect(manifestMatchesQuery(manifest, "formatter missing")).toBe(false);
  });
});
