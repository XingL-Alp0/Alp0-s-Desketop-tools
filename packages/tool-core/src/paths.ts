export const MAX_TOOL_PATH_LENGTH = 240;

/**
 * Relative tool file path:
 * - no absolute paths, backslashes, drive letters, query strings or fragments;
 * - no empty, "." or ".." path segments;
 * - no trailing slash;
 * - no ASCII control characters.
 *
 * Exposed as a string so it can be embedded into JSON Schema.
 */
export const TOOL_PATH_PATTERN =
  String.raw`^(?!/)(?!.*\\)(?!.*:)(?!.*\?)(?!.*#)(?!.*//)(?!.*/$)(?!.*(?:^|/)\.{1,2}(?:/|$))[^\u0000-\u001F]+$`;

/** Same rules as {@link TOOL_PATH_PATTERN}, with a required lowercase `.html` extension. */
export const HTML_ENTRY_PATTERN = `${TOOL_PATH_PATTERN.slice(0, -1)}\\.html$`;

const TOOL_PATH_REGEX = new RegExp(TOOL_PATH_PATTERN, "u");
const HTML_ENTRY_REGEX = new RegExp(HTML_ENTRY_PATTERN, "u");

export function isSafeToolPath(value: string): boolean {
  return value.length > 0 && value.length <= MAX_TOOL_PATH_LENGTH && TOOL_PATH_REGEX.test(value);
}

export function isSafeHtmlEntry(value: string): boolean {
  return value.length > 0 && value.length <= MAX_TOOL_PATH_LENGTH && HTML_ENTRY_REGEX.test(value);
}

/**
 * Normalizes an archive entry name. Leading `./` segments are tolerated because
 * many ZIP writers add them; everything else must already be a safe tool path.
 * Returns null for unsafe names.
 */
export function normalizeArchiveEntryName(name: string): string | null {
  let normalized = name;
  while (normalized.startsWith("./")) {
    normalized = normalized.slice(2);
  }
  return isSafeToolPath(normalized) ? normalized : null;
}
