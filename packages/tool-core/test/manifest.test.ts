import { describe, expect, it } from "vitest";
import {
  TOOL_CATEGORIES,
  TOOL_CATEGORY_IDS,
  assertToolManifest,
  getToolCategory,
  isSafeHtmlEntry,
  isSafeToolPath,
  validateToolManifest,
} from "../src/index";
import { makeManifest } from "./helpers";

describe("tool manifest", () => {
  it("accepts a complete manifest and fills default fields", () => {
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
    });

    expect(manifest.minToolboxVersion).toBe("0.1.0");
    expect(manifest.permissions).toEqual([]);
    expect(manifest.format).toBe("html");
  });

  it("supports all canonical categories", () => {
    for (const category of TOOL_CATEGORY_IDS) {
      expect(TOOL_CATEGORIES.some((item) => item.id === category)).toBe(true);
      expect(getToolCategory(category).label.length).toBeGreaterThan(0);
      expect(makeManifest({ category }).category).toBe(category);
    }
  });

  it("supports Chinese tags and optional permissions", () => {
    const manifest = makeManifest({
      tags: ["格式化", "开发"],
      permissions: ["network", "clipboard-write"],
    });
    expect(manifest.tags).toEqual(["格式化", "开发"]);
    expect(manifest.permissions).toEqual(["network", "clipboard-write"]);
  });

  it.each([
    ["unknown category", { category: "unknown" }],
    ["invalid schema version", { schemaVersion: 2 }],
    ["invalid id", { id: "Bad_ID" }],
    ["missing tags", { tags: [] }],
    ["too many tags", { tags: ["a", "b", "c", "d", "e", "f", "g", "h", "i"] }],
    ["uppercase tag", { tags: ["JSON"] }],
    ["invalid version", { version: "1.0" }],
    ["missing entry", { entry: "" }],
    ["non-html entry", { entry: "index.js" }],
    ["parent traversal entry", { entry: "../index.html" }],
    ["absolute entry", { entry: "/index.html" }],
    ["backslash entry", { entry: "pages\\\\index.html" }],
    ["unknown permission", { permissions: ["camera"] }],
    ["unknown field", { homepage: "https://example.test" }],
    ["empty summary", { summary: "" }],
    ["too long summary", { summary: "x".repeat(101) }],
  ])("rejects %s", (_label, override) => {
    const base = makeManifest();
    const validation = validateToolManifest({ ...base, ...override });
    expect(validation.ok).toBe(false);
  });

  it("reports readable issue paths", () => {
    const validation = validateToolManifest({
      ...makeManifest(),
      id: "BAD",
      tags: [],
    });
    expect(validation.ok).toBe(false);
    if (!validation.ok) {
      expect(validation.issues.some((issue) => issue.path === "id")).toBe(true);
      expect(validation.issues.some((issue) => issue.path === "tags")).toBe(true);
    }
  });

  it("has safe path rules", () => {
    expect(isSafeToolPath("index.html")).toBe(true);
    expect(isSafeToolPath("assets/app.js")).toBe(true);
    expect(isSafeToolPath("工具/页面.html")).toBe(true);
    expect(isSafeToolPath(".hidden/file.js")).toBe(true);
    expect(isSafeToolPath("a/.../b")).toBe(true);

    for (const unsafe of [
      "",
      "/index.html",
      "a/../b",
      "../b",
      "a/./b",
      "a//b",
      "a/",
      "a\\\\b",
      "C:/x",
      "a?b",
      "a#b",
      "line\\nbreak",
    ]) {
      expect(isSafeToolPath(unsafe), unsafe).toBe(false);
    }
    expect(isSafeHtmlEntry("index.html")).toBe(true);
    expect(isSafeHtmlEntry("index.HTML")).toBe(false);
    expect(isSafeHtmlEntry("assets/index.html")).toBe(true);
    expect(isSafeHtmlEntry("index.js")).toBe(false);
  });
});
