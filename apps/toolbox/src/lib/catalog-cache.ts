import {
  toolReleaseTag,
  validateToolManifest,
  type ToolRelease,
} from "@alp0/tool-core";
import { readStorageItem, removeStorageItem, writeStorageItem } from "./storage";

export interface CatalogCache {
  version: 1;
  repository: string;
  fetchedAt: string;
  skipped: number;
  releases: ToolRelease[];
}

const CACHE_PREFIX = "alp0-toolbox:catalog:v1:";

function cacheKey(repository: string): string {
  return `${CACHE_PREFIX}${repository}`;
}

function isValidCachedRelease(value: unknown): value is ToolRelease {
  if (!value || typeof value !== "object") {
    return false;
  }
  const entry = value as Partial<ToolRelease>;
  const validation = validateToolManifest(entry.manifest);
  if (!validation.ok) {
    return false;
  }
  return (
    entry.releaseTag === toolReleaseTag(validation.manifest) &&
    typeof entry.artifact?.url === "string" &&
    typeof entry.artifact?.name === "string" &&
    typeof entry.releaseName === "string" &&
    typeof entry.publishedAt === "string" &&
    typeof entry.prerelease === "boolean"
  );
}

export function readCatalogCache(repository: string): CatalogCache | null {
  const raw = readStorageItem(cacheKey(repository));
  if (!raw) {
    return null;
  }
  try {
    const parsed = JSON.parse(raw) as Partial<CatalogCache>;
    if (
      parsed.version !== 1 ||
      parsed.repository !== repository ||
      typeof parsed.fetchedAt !== "string" ||
      !Array.isArray(parsed.releases)
    ) {
      return null;
    }
    return {
      version: 1,
      repository,
      fetchedAt: parsed.fetchedAt,
      skipped: typeof parsed.skipped === "number" ? parsed.skipped : 0,
      releases: parsed.releases.filter(isValidCachedRelease),
    };
  } catch {
    return null;
  }
}

export function writeCatalogCache(
  repository: string,
  fetchedAt: string,
  skipped: number,
  releases: ToolRelease[],
): boolean {
  const cache: CatalogCache = {
    version: 1,
    repository,
    fetchedAt,
    skipped,
    releases,
  };
  return writeStorageItem(cacheKey(repository), JSON.stringify(cache));
}

export function removeCatalogCache(repository: string): void {
  removeStorageItem(cacheKey(repository));
}
