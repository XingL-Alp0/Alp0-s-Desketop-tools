export interface Semver {
  major: number;
  minor: number;
  patch: number;
  prerelease: Array<string | number>;
}

const IDENTIFIER = "(?:0|[1-9]\\d*|\\d*[A-Za-z-][0-9A-Za-z-]*)";

/**
 * SemVer 2.0.0 core version with optional pre-release and build metadata.
 * Build metadata is accepted but ignored for precedence, as required by SemVer.
 */
export const SEMVER_PATTERN = `^(0|[1-9]\\d*)\\.(0|[1-9]\\d*)\\.(0|[1-9]\\d*)(?:-(${IDENTIFIER}(?:\\.${IDENTIFIER})*))?(?:\\+([0-9A-Za-z-]+(?:\\.[0-9A-Za-z-]+)*))?$`;

const SEMVER_REGEX = new RegExp(SEMVER_PATTERN);

export function isValidSemver(value: string): boolean {
  return SEMVER_REGEX.test(value);
}

export function parseSemver(value: string): Semver | null {
  const match = SEMVER_REGEX.exec(value);
  if (!match) {
    return null;
  }
  const major = Number(match[1]);
  const minor = Number(match[2]);
  const patch = Number(match[3]);
  if (!Number.isSafeInteger(major) || !Number.isSafeInteger(minor) || !Number.isSafeInteger(patch)) {
    return null;
  }
  const prereleaseText = match[4];
  const prerelease = prereleaseText
    ? prereleaseText.split(".").map((identifier) => (/^\d+$/.test(identifier) ? Number(identifier) : identifier))
    : [];
  return { major, minor, patch, prerelease };
}

export function isSemverPrerelease(value: string): boolean {
  const parsed = parseSemver(value);
  return parsed !== null && parsed.prerelease.length > 0;
}

/** Returns a negative number, zero or a positive number like a comparator. */
export function compareSemver(left: string, right: string): number {
  const a = parseSemver(left);
  const b = parseSemver(right);
  if (!a || !b) {
    throw new Error(`无法比较无效的语义化版本：“${!a ? left : right}”`);
  }

  if (a.major !== b.major) return a.major - b.major;
  if (a.minor !== b.minor) return a.minor - b.minor;
  if (a.patch !== b.patch) return a.patch - b.patch;

  if (a.prerelease.length === 0 && b.prerelease.length === 0) return 0;
  if (a.prerelease.length === 0) return 1;
  if (b.prerelease.length === 0) return -1;

  const length = Math.max(a.prerelease.length, b.prerelease.length);
  for (let index = 0; index < length; index += 1) {
    const leftId = a.prerelease[index];
    const rightId = b.prerelease[index];
    if (leftId === undefined) return -1;
    if (rightId === undefined) return 1;
    if (leftId === rightId) continue;
    if (typeof leftId === "number" && typeof rightId === "number") {
      return leftId - rightId;
    }
    if (typeof leftId === "number") return -1;
    if (typeof rightId === "number") return 1;
    return leftId < rightId ? -1 : 1;
  }
  return 0;
}

export function isNewerVersion(candidate: string, current: string): boolean {
  return compareSemver(candidate, current) > 0;
}

/** Whether the running toolbox satisfies a tool's minimum version. */
export function isCompatibleWithToolbox(minToolboxVersion: string, toolboxVersion: string): boolean {
  return compareSemver(toolboxVersion, minToolboxVersion) >= 0;
}
