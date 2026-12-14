import { describe, expect, it } from "vitest";
import { strToU8, zipSync } from "fflate";
import {
  ToolPackageError,
  buildToolArtifact,
  embedManifestInHtml,
  extractManifestFromHtml,
  inspectToolArtifact,
  prepareRuntimeFiles,
  serializeManifestJson,
} from "../src/index";
import { makeManifest } from "./helpers";

const encoder = new TextEncoder();

function zip(files: Record<string, string>): Uint8Array {
  return zipSync(
    Object.fromEntries(Object.entries(files).map(([path, content]) => [path, strToU8(content)])),
  );
}

const page = "<!doctype html><html><head><title>Tool</title></head><body><main>Hello</main></body></html>";

describe("artifact inspection", () => {
  it("reads a ZIP without metadata for the import fallback flow", () => {
    const bytes = zip({ "index.html": page, "assets/app.js": "console.log('ok')" });
    const result = inspectToolArtifact("zip", bytes, "tool.zip");
    expect(result.manifestPresent).toBe(false);
    expect(result.embeddedManifest).toBeNull();
    expect(result.issues).toEqual([]);
    expect(result.entry).toBe("index.html");
    expect(result.entryOptions).toEqual(["index.html"]);
    expect(Object.keys(result.files)).toEqual(["index.html", "assets/app.js"]);
  });

  it("unwraps a single top-level ZIP directory", () => {
    const manifest = makeManifest();
    const bytes = zip({
      "my-tool/tool.json": serializeManifestJson(manifest),
      "my-tool/index.html": page,
      "my-tool/style.css": "body {}",
    });
    const result = inspectToolArtifact("zip", bytes, "wrapped.zip");
    expect(result.manifestPresent).toBe(true);
    expect(result.embeddedManifest).toEqual(manifest);
    expect(result.entry).toBe("index.html");
    expect(result.issues).toEqual([]);
    expect(result.warnings.join(" ")).toContain("my-tool");
    expect(result.files["index.html"]).toBeInstanceOf(Uint8Array);
    expect(result.files["my-tool/index.html"]).toBeUndefined();
  });

  it("reports missing entries and mismatched formats", () => {
    const manifest = makeManifest();
    const bytes = zip({
      "tool.json": serializeManifestJson(manifest),
      "other.html": page,
    });
    const missing = inspectToolArtifact("zip", bytes, "broken.zip");
    expect(missing.issues.some((issue) => issue.path === "entry")).toBe(true);
    expect(missing.entry).toBe("other.html");

    const htmlManifest = makeManifest({ format: "html" });
    const mismatch = inspectToolArtifact("zip", zip({
      "tool.json": serializeManifestJson(htmlManifest),
      "index.html": page,
    }), "mismatch.zip");
    expect(mismatch.issues.some((issue) => issue.path === "format")).toBe(true);
  });

  it("rejects ZIP path traversal and corrupt archives", () => {
    const traversal = zip({ "../evil.js": "alert(1)", "index.html": page });
    expect(() => inspectToolArtifact("zip", traversal, "evil.zip")).toThrow(ToolPackageError);

    expect(() => inspectToolArtifact("zip", new Uint8Array([1, 2, 3]), "broken.zip")).toThrow(
      ToolPackageError,
    );
  });

  it("reads single HTML with and without embedded metadata", () => {
    const manifest = makeManifest({ format: "html" });
    const html = embedManifestInHtml(page, manifest);
    const result = inspectToolArtifact("html", encoder.encode(html), "tool.html");
    expect(result.manifestPresent).toBe(true);
    expect(result.embeddedManifest).toEqual(manifest);
    expect(result.entry).toBe("index.html");
    expect(result.issues).toEqual([]);
    expect(extractManifestFromHtml(html).value).toEqual(manifest);

    const plain = inspectToolArtifact("html", encoder.encode(page), "plain.html");
    expect(plain.manifestPresent).toBe(false);
    expect(plain.embeddedManifest).toBeNull();
    expect(plain.issues).toEqual([]);
    expect(plain.entry).toBe("index.html");
  });

  it("reports invalid or mismatched HTML metadata", () => {
    const badHtml = page.replace(
      "<head>",
      '<head><script type="application/json" id="alp0-tool-manifest">{oops</script>',
    );
    const broken = inspectToolArtifact("html", encoder.encode(badHtml), "bad.html");
    expect(broken.manifestPresent).toBe(true);
    expect(broken.issues.length).toBeGreaterThan(0);

    const mismatchHtml = embedManifestInHtml(page, makeManifest({ format: "zip" }));
    const mismatch = inspectToolArtifact("html", encoder.encode(mismatchHtml), "mismatch.html");
    expect(mismatch.issues.some((issue) => issue.path === "format")).toBe(true);
  });
});

describe("artifact building and runtime preparation", () => {
  it("builds a canonical ZIP and reads it back", () => {
    const manifest = makeManifest();
    const built = buildToolArtifact(manifest, {
      "index.html": encoder.encode(page),
      "assets/app.js": encoder.encode("console.log('ok')"),
    });
    expect(built.fileName).toBe("sample-tool-1.0.0.zip");
    const inspection = inspectToolArtifact("zip", built.bytes, built.fileName);
    expect(inspection.embeddedManifest).toEqual(manifest);
    expect(inspection.issues).toEqual([]);
    expect(inspection.entry).toBe("index.html");
    expect(inspection.files["tool.json"]).toBeInstanceOf(Uint8Array);
    expect(inspection.files["assets/app.js"]).toBeInstanceOf(Uint8Array);
  });

  it("injects metadata for HTML artifacts and rejects multi-file HTML packages", () => {
    const manifest = makeManifest({ format: "html" });
    const built = buildToolArtifact(manifest, { "index.html": encoder.encode(page) });
    expect(built.fileName).toBe("sample-tool-1.0.0.html");
    expect(extractManifestFromHtml(new TextDecoder().decode(built.bytes)).value).toEqual(manifest);
    const inspection = inspectToolArtifact("html", built.bytes, built.fileName);
    expect(inspection.embeddedManifest).toEqual(manifest);
    expect(inspection.issues).toEqual([]);

    expect(() =>
      buildToolArtifact(manifest, {
        "index.html": encoder.encode(page),
        "style.css": encoder.encode("body {}"),
      }),
    ).toThrow(ToolPackageError);
  });

  it("prepares runtime files with refreshed metadata", () => {
    const manifest = makeManifest({ tags: ["old"] });
    const updated = makeManifest({ tags: ["new"] });
    const files = {
      "index.html": encoder.encode(page),
      "tool.json": encoder.encode(serializeManifestJson(manifest)),
    };
    const prepared = prepareRuntimeFiles(updated, files);
    expect(JSON.parse(new TextDecoder().decode(prepared["tool.json"]!))).toEqual(updated);
    expect(prepared["index.html"]).toBe(files["index.html"]);

    const html = prepareRuntimeFiles(
      makeManifest({ format: "html" }),
      { "index.html": encoder.encode(page) },
    );
    expect(extractManifestFromHtml(new TextDecoder().decode(html["index.html"]!)).value).toEqual(
      makeManifest({ format: "html" }),
    );
    expect(Object.keys(html)).toEqual(["index.html"]);
  });
});
