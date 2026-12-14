export const DEFAULT_TOOL_REPOSITORY = "XingL-Alp0/Alp0-s-Desketop-tools";

const OWNER_PATTERN = /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,37}[A-Za-z0-9])?$/;
const REPOSITORY_PATTERN = /^[A-Za-z0-9._-]{1,100}$/;

/**
 * Accepts `owner/repo`, an HTTPS GitHub URL, or the common `git@github.com:owner/repo.git`
 * form and returns the canonical `owner/repo`. Returns null for anything else.
 */
export function normalizeRepository(input: string): string | null {
  let value = input.trim();
  if (!value) {
    return null;
  }

  value = value.replace(/^git@github\.com:/i, "");
  if (/^https?:\/\//i.test(value)) {
    try {
      const url = new URL(value);
      if (url.hostname.toLowerCase() !== "github.com" && url.hostname.toLowerCase() !== "www.github.com") {
        return null;
      }
      value = url.pathname;
    } catch {
      return null;
    }
  }

  value = value.replace(/^\/+|\/+$/g, "").replace(/\.git$/i, "");
  const segments = value.split("/");
  if (segments.length !== 2) {
    return null;
  }
  const owner = segments[0]!;
  const repository = segments[1]!;
  if (!OWNER_PATTERN.test(owner) || !REPOSITORY_PATTERN.test(repository)) {
    return null;
  }
  if (repository === "." || repository === "..") {
    return null;
  }
  return `${owner}/${repository}`;
}
