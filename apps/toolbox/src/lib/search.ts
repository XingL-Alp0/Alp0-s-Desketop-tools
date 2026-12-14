import { getToolCategory, type ToolManifest } from "@alp0/tool-core";

export function manifestMatchesQuery(manifest: ToolManifest, query: string): boolean {
  const normalized = query.trim().toLocaleLowerCase();
  if (!normalized) {
    return true;
  }
  const haystack = [
    manifest.name,
    manifest.id,
    manifest.summary,
    manifest.description ?? "",
    manifest.author,
    manifest.category,
    getToolCategory(manifest.category).label,
    ...manifest.tags,
  ]
    .join(" ")
    .toLocaleLowerCase();
  return normalized.split(/\s+/u).every((part) => haystack.includes(part));
}
