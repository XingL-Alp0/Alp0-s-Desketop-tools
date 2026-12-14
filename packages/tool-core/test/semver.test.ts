import { describe, expect, it } from "vitest";
import {
  compareSemver,
  isCompatibleWithToolbox,
  isNewerVersion,
  isSemverPrerelease,
  isValidSemver,
  parseSemver,
} from "../src/index";

describe("semver", () => {
  it("parses versions and pre-release identifiers", () => {
    expect(parseSemver("1.2.3")).toEqual({ major: 1, minor: 2, patch: 3, prerelease: [] });
    expect(parseSemver("1.0.0-beta.2")).toEqual({
      major: 1,
      minor: 0,
      patch: 0,
      prerelease: ["beta", 2],
    });
    expect(parseSemver("v1.0.0")).toBeNull();
    expect(parseSemver("01.0.0")).toBeNull();
    expect(parseSemver("1.0")).toBeNull();
    expect(isValidSemver("1.0.0+build.7")).toBe(true);
  });

  it("orders versions according to SemVer precedence", () => {
    const ordered = [
      "1.0.0-alpha",
      "1.0.0-alpha.1",
      "1.0.0-alpha.beta",
      "1.0.0-beta",
      "1.0.0-beta.2",
      "1.0.0-beta.11",
      "1.0.0-rc.1",
      "1.0.0",
      "1.0.1",
      "1.1.0",
      "2.0.0",
    ];
    for (let index = 0; index < ordered.length - 1; index += 1) {
      expect(compareSemver(ordered[index]!, ordered[index + 1]!)).toBeLessThan(0);
      expect(compareSemver(ordered[index + 1]!, ordered[index]!)).toBeGreaterThan(0);
    }
    expect(compareSemver("1.0.0+build.1", "1.0.0+build.2")).toBe(0);
    expect(isSemverPrerelease("1.0.0-rc.1")).toBe(true);
    expect(isSemverPrerelease("1.0.0")).toBe(false);
  });

  it("compares versions for updates and compatibility", () => {
    expect(isNewerVersion("1.2.0", "1.1.9")).toBe(true);
    expect(isNewerVersion("1.1.0", "1.1.0")).toBe(false);
    expect(isCompatibleWithToolbox("0.1.0", "0.1.0")).toBe(true);
    expect(isCompatibleWithToolbox("0.2.0", "0.1.0")).toBe(false);
    expect(isCompatibleWithToolbox("0.1.0", "0.2.0")).toBe(true);
  });

  it("throws for invalid versions in comparisons", () => {
    expect(() => compareSemver("bad", "1.0.0")).toThrow();
  });
});
