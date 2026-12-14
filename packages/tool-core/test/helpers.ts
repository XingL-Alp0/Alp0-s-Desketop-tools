import {
  artifactFileName,
  assertToolManifest,
  manifestFileName,
  renderReleaseBody,
  toolReleaseTag,
  type GitHubRelease,
  type ToolManifest,
  type ToolManifestInput,
} from "../src/index";

export function makeManifest(overrides: Partial<ToolManifestInput> = {}): ToolManifest {
  return assertToolManifest({
    schemaVersion: 1,
    id: "sample-tool",
    name: "示例工具",
    version: "1.0.0",
    format: "zip",
    category: "utility",
    tags: ["sample", "utility"],
    summary: "一个用于测试的工具。",
    description: "这是测试用工具的长描述。",
    author: "Tester",
    license: "MIT",
    entry: "index.html",
    minToolboxVersion: "0.1.0",
    permissions: [],
    ...overrides,
  });
}

export function makeRelease(manifest: ToolManifest, overrides: Partial<GitHubRelease> = {}): GitHubRelease {
  return {
    tag_name: toolReleaseTag(manifest),
    name: `[Test] ${manifest.name} v${manifest.version}`,
    body: renderReleaseBody(manifest),
    html_url: `https://github.com/example/repo/releases/tag/${encodeURIComponent(toolReleaseTag(manifest))}`,
    published_at: "2026-01-01T00:00:00Z",
    prerelease: false,
    draft: false,
    assets: [
      {
        name: artifactFileName(manifest),
        browser_download_url: `https://example.test/${artifactFileName(manifest)}`,
        size: 1234,
      },
      {
        name: manifestFileName(manifest),
        browser_download_url: `https://example.test/${manifestFileName(manifest)}`,
        size: 456,
      },
    ],
    ...overrides,
  };
}
