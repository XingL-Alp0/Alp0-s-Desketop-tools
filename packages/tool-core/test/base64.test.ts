import { describe, expect, it } from "vitest";
import { base64ToBytes, bytesToBase64, decodeBase64Utf8, encodeBase64Utf8 } from "../src/index";

describe("base64", () => {
  it("round-trips UTF-8 and arbitrary bytes", () => {
    for (const text of ["", "hello", "Alp0 工具箱", "line1\nline2", "😀🚀"]) {
      expect(decodeBase64Utf8(encodeBase64Utf8(text))).toBe(text);
    }
    for (const bytes of [
      new Uint8Array(),
      new Uint8Array([0]),
      new Uint8Array([0, 1, 2]),
      new Uint8Array([0, 255, 1, 254, 2]),
      Uint8Array.from({ length: 1024 }, (_, index) => index % 256),
    ]) {
      expect(base64ToBytes(bytesToBase64(bytes))).toEqual(bytes);
    }
  });

  it("accepts whitespace and rejects malformed input", () => {
    expect(decodeBase64Utf8("aGVs\nbG8=")).toBe("hello");
    expect(() => base64ToBytes("a")).toThrow();
    expect(() => base64ToBytes("====nope")).toThrow();
    expect(() => base64ToBytes("aGVsbG8==")).toThrow();
    expect(() => base64ToBytes("aGVsbG8=x")).toThrow();
  });
});
