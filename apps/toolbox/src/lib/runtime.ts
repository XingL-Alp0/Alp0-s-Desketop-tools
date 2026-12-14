/**
 * Tools run in a sandboxed iframe with an opaque origin. The runtime document
 * is built by lib/runtime-document.ts and injected into that iframe as a blob.
 * No same-origin privilege, popups or top navigation are granted.
 */
export function runtimeSandbox(permissions: readonly string[]): string {
  const flags = ["allow-scripts", "allow-forms", "allow-modals"];
  if (permissions.includes("downloads")) {
    flags.push("allow-downloads");
  }
  return flags.join(" ");
}

export function runtimeAllow(permissions: readonly string[]): string | undefined {
  const features: string[] = [];
  if (permissions.includes("clipboard-read")) {
    features.push("clipboard-read");
  }
  if (permissions.includes("clipboard-write")) {
    features.push("clipboard-write");
  }
  return features.length > 0 ? features.join("; ") : undefined;
}
