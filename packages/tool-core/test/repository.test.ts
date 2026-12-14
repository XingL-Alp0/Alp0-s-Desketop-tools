import { describe, expect, it } from "vitest";
import { DEFAULT_TOOL_REPOSITORY, normalizeRepository } from "../src/index";

describe("repository input", () => {
  it("accepts owner/repo and common GitHub URL forms", () => {
    expect(normalizeRepository("XingL-Alp0/Alp0-s-Desketop-tools")).toBe(
      "XingL-Alp0/Alp0-s-Desketop-tools",
    );
    expect(normalizeRepository(" https://github.com/XingL-Alp0/Alp0-s-Desketop-tools/ ")).toBe(
      "XingL-Alp0/Alp0-s-Desketop-tools",
    );
    expect(normalizeRepository("https://github.com/XingL-Alp0/Alp0-s-Desketop-tools.git")).toBe(
      "XingL-Alp0/Alp0-s-Desketop-tools",
    );
    expect(normalizeRepository("git@github.com:XingL-Alp0/Alp0-s-Desketop-tools.git")).toBe(
      "XingL-Alp0/Alp0-s-Desketop-tools",
    );
    expect(normalizeRepository(DEFAULT_TOOL_REPOSITORY)).toBe(DEFAULT_TOOL_REPOSITORY);
  });

  it("rejects other hosts and malformed values", () => {
    for (const input of [
      "",
      "owner",
      "owner/repo/extra",
      "https://gitlab.com/owner/repo",
      "https://github.com/owner",
      "owner/re po",
      "-owner/repo",
      "owner/..",
    ]) {
      expect(normalizeRepository(input), input).toBeNull();
    }
  });
});
