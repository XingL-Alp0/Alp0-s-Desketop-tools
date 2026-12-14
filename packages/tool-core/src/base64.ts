const ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
const LOOKUP = new Map<string, number>();

for (let index = 0; index < ALPHABET.length; index += 1) {
  LOOKUP.set(ALPHABET[index]!, index);
}

export function bytesToBase64(bytes: Uint8Array): string {
  let output = "";
  for (let index = 0; index < bytes.length; index += 3) {
    const b0 = bytes[index]!;
    const hasB1 = index + 1 < bytes.length;
    const hasB2 = index + 2 < bytes.length;
    const b1 = hasB1 ? bytes[index + 1]! : 0;
    const b2 = hasB2 ? bytes[index + 2]! : 0;
    output += ALPHABET[b0 >> 2]!;
    output += ALPHABET[((b0 & 0x03) << 4) | (b1 >> 4)]!;
    output += hasB1 ? ALPHABET[((b1 & 0x0f) << 2) | (b2 >> 6)]! : "=";
    output += hasB2 ? ALPHABET[b2 & 0x3f]! : "=";
  }
  return output;
}

export function base64ToBytes(input: string): Uint8Array {
  const text = input.replace(/\s+/g, "");
  if (text.length === 0) {
    return new Uint8Array();
  }
  if (text.length % 4 !== 0) {
    throw new Error("无效的 Base64 数据");
  }

  const output: number[] = [];
  for (let index = 0; index < text.length; index += 4) {
    const chunk = text.slice(index, index + 4);
    const isLast = index + 4 === text.length;
    if (chunk.endsWith("==")) {
      if (!isLast || !/^[A-Za-z0-9+/]{2}==$/.test(chunk)) {
        throw new Error("无效的 Base64 数据");
      }
    } else if (chunk.endsWith("=")) {
      if (!isLast || !/^[A-Za-z0-9+/]{3}=$/.test(chunk)) {
        throw new Error("无效的 Base64 数据");
      }
    } else if (!/^[A-Za-z0-9+/]{4}$/.test(chunk)) {
      throw new Error("无效的 Base64 数据");
    }

    const c0 = LOOKUP.get(chunk[0]!);
    const c1 = LOOKUP.get(chunk[1]!);
    if (c0 === undefined || c1 === undefined) {
      throw new Error("无效的 Base64 数据");
    }
    output.push((c0 << 2) | (c1 >> 4));

    if (chunk[2] !== "=") {
      const c2 = LOOKUP.get(chunk[2]!);
      if (c2 === undefined) {
        throw new Error("无效的 Base64 数据");
      }
      output.push(((c1 & 0x0f) << 4) | (c2 >> 2));
      if (chunk[3] !== "=") {
        const c3 = LOOKUP.get(chunk[3]!);
        if (c3 === undefined) {
          throw new Error("无效的 Base64 数据");
        }
        output.push(((c2 & 0x03) << 6) | c3);
      }
    }
  }
  return Uint8Array.from(output);
}

export function encodeBase64Utf8(text: string): string {
  return bytesToBase64(new TextEncoder().encode(text));
}

export function decodeBase64Utf8(base64: string): string {
  return new TextDecoder().decode(base64ToBytes(base64));
}
