import { describe, expect, it } from "vitest";
import {
  artifactFileName,
  encodeReleaseManifestMarker,
  extractReleaseManifest,
  manifestFileName,
  parseToolRelease,
  parseToolReleaseTag,
  renderReleaseBody,
  selectLatestReleases,
  toolReleaseTag,
  type ToolRelease,
} from "../src/index";
import { makeManifest, makeRelease } from "./helpers";

describe("release conventions", () => {
  it("builds and parses canonical category-scoped tags", () => {
    const manifest = makeManifest({ id: "json-formatter", category: "developer", version: "1.2.3-beta.1" });
    const tag = toolReleaseTag(manifest);
    expect(tag).toBe("tool/developer/json-formatter@v1.2.3-beta.1");
    expect(parseToolReleaseTag(tag)).toEqual({
      category: "developer",
      id: "json-formatter",
      version: "1.2.3-beta.1",
    });
    expect(parseToolReleaseTag("v1.2.3")).toBeNull();
    expect(parseToolReleaseTag("tool/unknown/id@v1.0.0")).toBeNull();
    expect(parseToolReleaseTag("tool/developer/bad_id@v1.0.0")).toBeNull();
  });

  it("uses stable asset and manifest file names", () => {
    const manifest = makeManifest({ id: "my-tool", version: "2.0.0", format: "html" });
    expect(artifactFileName(manifest)).toBe("my-tool-2.0.0.html");
    expect(manifestFileName(manifest)).toBe("my-tool-2.0.0.tool.json");
  });

  it("renders a human release body with a recoverable encoded manifest", () => {
    const manifest = makeManifest({ description: "Description with --> tricky comment markers." });
    const body = renderReleaseBody(manifest);
    expect(body).toContain("## 工具信息");
    expect(body).toContain("tool/utility/sample-tool@v1.0.0");
    expect(body).toContain(encodeReleaseManifestMarker(manifest));
    expect(extractReleaseManifest(body)).toEqual(manifest);
    expect(extractReleaseManifest("no marker")).toBeNull();
    expect(extractReleaseManifest("<!-- alp0-tool-manifest:v1:@@@ -->")).toBeNull();
  });

  it("parses a complete release into a catalog entry", () => {
    const manifest = makeManifest();
    const release = makeRelease(manifest);
    const parsed = parseToolRelease(release);
    expect(parsed).not.toBeNull();
    expect(parsed!.manifest).toEqual(manifest);
    expect(parsed!.releaseTag).toBe(toolReleaseTag(manifest));
    expect(parsed!.artifact).toEqual({
      name: artifactFileName(manifest),
      url: `https://example.test/${artifactFileName(manifest)}`,
      size: 1234,
    });
    expect(parsed!.manifestAsset?.name).toBe(manifestFileName(manifest));
    expect(parsed!.prerelease).toBe(false);
  });

  it("rejects incomplete or inconsistent releases", () => {
    const manifest = makeManifest();
    expect(parseToolRelease(makeRelease(manifest, { draft: true }))).toBeNull();
    expect(parseToolRelease(makeRelease(manifest, { body: "No manifest here" }))).toBeNull();
    expect(parseToolRelease(makeRelease(manifest, { tag_name: "tool/utility/other@v1.0.0" }))).toBeNull();
    expect(parseToolRelease(makeRelease(manifest, { assets: [] }))).toBeNull();
    expect(
      parseToolRelease(
        makeRelease(manifest, {
          assets: [{ name: "wrong.zip", browser_download_url: "https://example.test/wrong.zip" }],
        }),
      ),
    ).toBeNull();

    const wrongTagManifest = makeManifest({ version: "1.1.0" });
    const release = makeRelease(manifest, {
      body: renderReleaseBody(wrongTagManifest),
    });
    expect(parseToolRelease(release)).toBeNull();
  });

  it("marks pre-release versions as pre-release", () => {
    const manifest = makeManifest({ version: "1.1.0-beta.1" });
    const parsed = parseToolRelease(makeRelease(manifest, { prerelease: false }));
    expect(parsed!.prerelease).toBe(true);
  });

  it("selects the latest stable release for each tool", () => {
    const releases: ToolRelease[] = [];
    for (const version of ["1.0.0", "1.2.0", "1.1.0", "2.0.0-beta.1"]) {
      const manifest = makeManifest({ version });
      const parsed = parseToolRelease(makeRelease(manifest));
      expect(parsed).not.toBeNull();
      releases.push(parsed!);
    }
    const other = parseToolRelease(makeRelease(makeManifest({ id: "another-tool", version: "0.3.0" })))!;
    releases.push(other);

    const latest = selectLatestReleases(releases);
    expect(latest).toHaveLength(2);
    expect(latest.find((release) => release.manifest.id === "sample-tool")?.manifest.version).toBe("1.2.0");
    expect(latest.find((release) => release.manifest.id === "another-tool")?.manifest.version).toBe("0.3.0");
  });

  it("matches identity fields across catalog and artifact metadata", () => {
    const manifest = makeManifest();
    const releaseWithManualName = makeRelease(manifest, { name: null });
    expect(parseToolRelease(releaseWithManualName)!.releaseName).toContain("示例工具");
  });
});
