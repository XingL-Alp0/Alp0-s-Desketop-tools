import { describe, expect, it } from "vitest";
import {
  HTML_MANIFEST_SCRIPT_ID,
  embedManifestInHtml,
  extractManifestFromHtml,
  readEmbeddedManifest,
  serializeManifestForHtml,
} from "../src/index";
import { makeManifest } from "./helpers";

const page = "<!doctype html><html><head><title>Tool</title></head><body><button>Go</button></body></html>";

describe("HTML metadata embedding", () => {
  it("embeds metadata into <head> and extracts it again", () => {
    const manifest = makeManifest({ format: "html", id: "html-tool" });
    const output = embedManifestInHtml(page, manifest);
    expect(output).toContain(`id="${HTML_MANIFEST_SCRIPT_ID}"`);
    expect(output.indexOf(HTML_MANIFEST_SCRIPT_ID)).toBeLessThan(output.indexOf("<title>"));
    const extraction = extractManifestFromHtml(output);
    expect(extraction.present).toBe(true);
    expect(extraction.value).toEqual(manifest);
    expect(readEmbeddedManifest(output)).toEqual({ ok: true, present: true, manifest });
  });

  it("replaces an existing metadata block instead of duplicating it", () => {
    const first = embedManifestInHtml(page, makeManifest({ format: "html", version: "1.0.0" }));
    const second = embedManifestInHtml(first, makeManifest({ format: "html", version: "1.1.0" }));
    expect(second.match(new RegExp(`id="${HTML_MANIFEST_SCRIPT_ID}"`, "g"))).toHaveLength(1);
    const extraction = extractManifestFromHtml(second);
    expect(extraction.present).toBe(true);
    expect((extraction.value as { version: string }).version).toBe("1.1.0");
  });

  it("handles documents without a head element", () => {
    const manifest = makeManifest({ format: "html" });
    const html = embedManifestInHtml("<div>plain fragment</div>", manifest);
    expect(extractManifestFromHtml(html).value).toEqual(manifest);
  });

  it("escapes HTML-significant characters in metadata", () => {
    const manifest = makeManifest({
      format: "html",
      description: "Contains </script><!-- comment --> characters",
    });
    const serialized = serializeManifestForHtml(manifest);
    expect(serialized).not.toContain("</script>");
    const output = embedManifestInHtml(page, manifest);
    expect(extractManifestFromHtml(output).value).toEqual(manifest);
    expect(output.match(/<\/script>/g)).toHaveLength(1);
  });

  it("reports missing metadata and broken metadata", () => {
    expect(extractManifestFromHtml(page)).toEqual({ present: false, value: null, error: null });
    expect(readEmbeddedManifest(page).ok).toBe(false);

    const broken = page.replace(
      "<head>",
      `<head><script type="application/json" id="${HTML_MANIFEST_SCRIPT_ID}">{broken</script>`,
    );
    const extraction = extractManifestFromHtml(broken);
    expect(extraction.present).toBe(true);
    expect(extraction.error).toBeTruthy();
    expect(readEmbeddedManifest(broken).ok).toBe(false);
  });

  it("ignores unrelated JSON scripts", () => {
    const html = page.replace(
      "<head>",
      '<head><script type="application/json" id="some-other-data">{"a":1}</script>',
    );
    expect(extractManifestFromHtml(html).present).toBe(false);
  });
});
