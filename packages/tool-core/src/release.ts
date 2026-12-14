import { decodeBase64Utf8, encodeBase64Utf8 } from "./base64";
import { getToolCategory, isToolCategoryId, type ToolCategoryId } from "./categories";
import { validateToolManifest, type ToolManifest } from "./manifest";
import { compareSemver, isSemverPrerelease, isValidSemver } from "./semver";

export const TOOL_RELEASE_TAG_PREFIX = "tool";
const TOOL_RELEASE_TAG_REGEX = /^tool\/([a-z0-9-]+)\/([a-z0-9]+(?:-[a-z0-9]+)*)@v(.+)$/;

export interface ToolReleaseRef {
  category: ToolCategoryId;
  id: string;
  version: string;
}

export function toolReleaseTag(
  manifest: Pick<ToolManifest, "category" | "id" | "version">,
): string {
  return `${TOOL_RELEASE_TAG_PREFIX}/${manifest.category}/${manifest.id}@v${manifest.version}`;
}

export function parseToolReleaseTag(tag: string): ToolReleaseRef | null {
  const match = TOOL_RELEASE_TAG_REGEX.exec(tag);
  if (!match) {
    return null;
  }
  const category = match[1]!;
  const id = match[2]!;
  const version = match[3]!;
  if (!isToolCategoryId(category) || id.length < 2 || id.length > 48 || !isValidSemver(version)) {
    return null;
  }
  return { category, id, version };
}

export function artifactFileName(manifest: Pick<ToolManifest, "id" | "version" | "format">): string {
  return `${manifest.id}-${manifest.version}.${manifest.format}`;
}

export function manifestFileName(manifest: Pick<ToolManifest, "id" | "version">): string {
  return `${manifest.id}-${manifest.version}.tool.json`;
}

export function releaseTitle(manifest: Pick<ToolManifest, "name" | "version" | "category">): string {
  return `[${getToolCategory(manifest.category).label}] ${manifest.name} v${manifest.version}`;
}

const RELEASE_MANIFEST_MARKER_REGEX =
  /<!--\s*alp0-tool-manifest:v1:([A-Za-z0-9+/=]+)\s*-->/;

export function encodeReleaseManifestMarker(manifest: ToolManifest): string {
  return `<!-- alp0-tool-manifest:v1:${encodeBase64Utf8(JSON.stringify(manifest))} -->`;
}

export function extractReleaseManifest(body: string | null | undefined): unknown | null {
  if (!body) {
    return null;
  }
  const match = RELEASE_MANIFEST_MARKER_REGEX.exec(body);
  if (!match) {
    return null;
  }
  try {
    return JSON.parse(decodeBase64Utf8(match[1]!)) as unknown;
  } catch {
    return null;
  }
}

export function renderReleaseBody(manifest: ToolManifest): string {
  const category = getToolCategory(manifest.category);
  const lines = [`# ${manifest.name} v${manifest.version}`, "", manifest.summary, ""];
  if (manifest.description?.trim()) {
    lines.push(manifest.description.trim(), "");
  }
  lines.push(
    "## 工具信息",
    "",
    `- 分类：${category.label}（\`${manifest.category}\`）`,
    `- 标签：${manifest.tags.map((tag) => `\`${tag}\``).join("、")}`,
    `- 作者：${manifest.author}`,
    `- 许可证：${manifest.license}`,
    `- 格式：\`${manifest.format}\``,
    `- 入口：\`${manifest.entry}\``,
    `- 最低工具箱版本：\`${manifest.minToolboxVersion}\``,
    "",
    "## 安装",
    "",
    "在 Alp0 工具箱中点击「同步」即可在「发现工具」中看到它；也可以下载下方的 ZIP / HTML 资源，通过「导入工具」手动安装。",
    "",
    "## 发布信息",
    "",
    `- 发布标签：\`${toolReleaseTag(manifest)}\``,
    `- 工具资源：\`${artifactFileName(manifest)}\``,
    `- 元数据快照：\`${manifestFileName(manifest)}\``,
    "",
    encodeReleaseManifestMarker(manifest),
    "",
  );
  return lines.join("\n");
}

export interface GitHubReleaseAsset {
  name: string;
  browser_download_url?: string | null;
  size?: number;
  content_type?: string;
}

export interface GitHubRelease {
  tag_name?: string | null;
  name?: string | null;
  body?: string | null;
  html_url?: string | null;
  published_at?: string | null;
  created_at?: string | null;
  prerelease?: boolean;
  draft?: boolean;
  assets?: GitHubReleaseAsset[];
}

export interface ToolReleaseAsset {
  name: string;
  url: string;
  size: number;
}

export interface ToolRelease {
  manifest: ToolManifest;
  releaseTag: string;
  releaseName: string;
  releaseUrl: string;
  publishedAt: string;
  prerelease: boolean;
  artifact: ToolReleaseAsset;
  manifestAsset: ToolReleaseAsset | null;
}

export function manifestIdentityMatches(
  left: Pick<ToolManifest, "id" | "version" | "format" | "category" | "entry">,
  right: Pick<ToolManifest, "id" | "version" | "format" | "category" | "entry">,
): boolean {
  return (
    left.id === right.id &&
    left.version === right.version &&
    left.format === right.format &&
    left.category === right.category &&
    left.entry === right.entry
  );
}

/**
 * Turns a GitHub release into a catalog entry. Releases are valid only when the
 * tag, the hidden manifest marker, and the asset names all follow the spec.
 */
export function parseToolRelease(release: GitHubRelease): ToolRelease | null {
  if (release.draft) {
    return null;
  }
  const tag = release.tag_name ?? "";
  const tagRef = parseToolReleaseTag(tag);
  if (!tagRef) {
    return null;
  }
  const rawManifest = extractReleaseManifest(release.body);
  if (rawManifest === null) {
    return null;
  }
  const validation = validateToolManifest(rawManifest);
  if (!validation.ok) {
    return null;
  }
  const manifest = validation.manifest;
  if (toolReleaseTag(manifest) !== tag) {
    return null;
  }
  if (
    manifest.id !== tagRef.id ||
    manifest.category !== tagRef.category ||
    manifest.version !== tagRef.version
  ) {
    return null;
  }

  const assets = release.assets ?? [];
  const expectedArtifact = artifactFileName(manifest);
  const artifactAsset = assets.find(
    (asset) => asset.name === expectedArtifact && Boolean(asset.browser_download_url),
  );
  if (!artifactAsset?.browser_download_url) {
    return null;
  }
  const manifestAsset = assets.find(
    (asset) => asset.name === manifestFileName(manifest) && Boolean(asset.browser_download_url),
  );

  return {
    manifest,
    releaseTag: tag,
    releaseName: release.name?.trim() || releaseTitle(manifest),
    releaseUrl: release.html_url ?? "",
    publishedAt: release.published_at ?? release.created_at ?? "",
    prerelease: Boolean(release.prerelease) || isSemverPrerelease(manifest.version),
    artifact: {
      name: artifactAsset.name,
      url: artifactAsset.browser_download_url!,
      size: typeof artifactAsset.size === "number" && Number.isFinite(artifactAsset.size) ? artifactAsset.size : 0,
    },
    manifestAsset:
      manifestAsset?.browser_download_url
        ? {
            name: manifestAsset.name,
            url: manifestAsset.browser_download_url,
            size: typeof manifestAsset.size === "number" && Number.isFinite(manifestAsset.size) ? manifestAsset.size : 0,
          }
        : null,
  };
}

/**
 * Keeps one latest stable release per tool id. Pre-releases (release flag or
 * SemVer suffix) are omitted from the default catalog.
 */
export function selectLatestReleases(releases: readonly ToolRelease[]): ToolRelease[] {
  const latest = new Map<string, ToolRelease>();
  for (const release of releases) {
    if (release.prerelease) {
      continue;
    }
    const current = latest.get(release.manifest.id);
    if (!current) {
      latest.set(release.manifest.id, release);
      continue;
    }
    const comparison = compareSemver(release.manifest.version, current.manifest.version);
    if (comparison > 0 || (comparison === 0 && release.publishedAt > current.publishedAt)) {
      latest.set(release.manifest.id, release);
    }
  }
  return [...latest.values()].sort((left, right) => {
    if (left.publishedAt !== right.publishedAt) {
      return right.publishedAt.localeCompare(left.publishedAt);
    }
    return left.manifest.name.localeCompare(right.manifest.name, "zh-Hans-CN");
  });
}
