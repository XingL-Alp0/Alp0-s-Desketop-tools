import { describe, expect, it } from "vitest";
import {
  TOOLBOX_VERSION,
  assertToolManifest,
  buildToolArtifact,
  inspectToolArtifact,
  type ToolArtifactReadResult,
  type ToolManifestInput,
} from "@alp0/tool-core";
import {
  initialImportForm,
  parseTagsInput,
  slugifyToolId,
  validateImportForm,
} from "./import-form";

const encoder = new TextEncoder();

function makeManifest(overrides: Partial<ToolManifestInput> = {}) {
  return assertToolManifest({
    schemaVersion: 1,
    id: "test-tool",
    name: "测试工具",
    version: "1.0.0",
    format: "html",
    category: "utility",
    tags: ["test"],
    summary: "测试工具简介。",
    description: "测试工具的详细说明。",
    author: "Tester",
    license: "MIT",
    entry: "index.html",
    minToolboxVersion: "0.1.0",
    permissions: [],
    ...overrides,
  });
}

function makeHtmlInspection(): ToolArtifactReadResult {
  const manifest = makeManifest();
  const built = buildToolArtifact(manifest, {
    "index.html": encoder.encode("<!doctype html><html><head><title>T</title></head><body>OK</body></html>"),
  });
  return inspectToolArtifact("html", built.bytes, built.fileName);
}

function makePlainInspection(): ToolArtifactReadResult {
  return {
    format: "html",
    fileName: "plain-html-tool.html",
    files: {
      "index.html": encoder.encode("<!doctype html><html><body>plain</body></html>"),
    },
    entry: "index.html",
    entryOptions: ["index.html"],
    manifestPresent: false,
    embeddedManifest: null,
    rawManifest: null,
    issues: [],
    warnings: [],
  };
}

describe("import form helpers", () => {
  it("creates valid defaults for HTML without metadata", () => {
    const inspection = makePlainInspection();
    const form = initialImportForm(inspection);
    expect(form).toMatchObject({
      id: "plain-html-tool",
      name: "plain-html-tool",
      version: "1.0.0",
      category: "other",
      tags: "imported",
      author: "本地导入",
      license: "UNLICENSED",
      entry: "index.html",
      minToolboxVersion: TOOLBOX_VERSION,
      permissions: [],
    });
    const result = validateImportForm(inspection, form);
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.manifest.format).toBe("html");
      expect(result.manifest.summary).toContain("plain-html-tool.html");
    }
  });

  it("prefills metadata from a valid HTML package", () => {
    const inspection = makeHtmlInspection();
    const form = initialImportForm(inspection);
    expect(form.id).toBe("test-tool");
    expect(form.name).toBe("测试工具");
    expect(form.tags).toBe("test");
    expect(form.description).toBe("测试工具的详细说明。");
    const result = validateImportForm(inspection, form);
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.manifest).toEqual(inspection.embeddedManifest);
      expect(result.files["index.html"]).toBeInstanceOf(Uint8Array);
    }
  });

  it("rebuilds embedded HTML metadata after edits", () => {
    const inspection = makeHtmlInspection();
    const form = {
      ...initialImportForm(inspection),
      name: "改名后的工具",
      description: "新的说明",
      tags: "one, two, 中文",
    };
    const result = validateImportForm(inspection, form);
    expect(result.ok).toBe(true);
    if (result.ok) {
      const html = new TextDecoder().decode(result.files["index.html"]);
      expect(html).toContain("改名后的工具");
      expect(html).toContain("新的说明");
      expect(result.manifest.tags).toEqual(["one", "two", "中文"]);
    }
  });

  it("normalizes, deduplicates and lowercases tags", () => {
    expect(parseTagsInput(" JSON, formatter\nformatter  中文, #demo")).toEqual([
      "json",
      "formatter",
      "中文",
      "demo",
    ]);
    expect(parseTagsInput("，，  ")).toEqual([]);
  });

  it("creates stable valid IDs", () => {
    expect(slugifyToolId("JSON Formatter!", "ignored")).toBe("json-formatter");
    expect(slugifyToolId("A", "Seed")).toBe(slugifyToolId("A", "Seed"));
    expect(slugifyToolId("A", "Seed")).toMatch(/^local-[a-z0-9]+$/);
    expect(slugifyToolId("工具", "工具.html")).toMatch(/^local-[a-z0-9]+$/);
    expect(slugifyToolId("x".repeat(80), "seed")).toHaveLength(48);
  });

  it("reports invalid fields without throwing", () => {
    const inspection = makeHtmlInspection();
    const form = {
      ...initialImportForm(inspection),
      id: "BAD_ID",
      version: "1.0",
      tags: "bad_tag",
    };
    const result = validateImportForm(inspection, form);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.fieldErrors.id).toBeTruthy();
      expect(result.fieldErrors.version).toBeTruthy();
      expect(result.fieldErrors.tags).toBeTruthy();
    }
  });

  it("blocks entries that are not present in the package", () => {
    const inspection = makeHtmlInspection();
    const form = { ...initialImportForm(inspection), entry: "ghost.html" };
    const result = validateImportForm(inspection, form);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.fieldErrors.entry).toContain("入口文件");
    }
  });

  it("rejects tools that need a newer toolbox", () => {
    const inspection = makeHtmlInspection();
    const form = { ...initialImportForm(inspection), minToolboxVersion: "99.0.0" };
    const result = validateImportForm(inspection, form);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.fieldErrors.minToolboxVersion).toContain("需要工具箱");
    }
  });
});
