/**
 * Tools always run in a sandboxed iframe.
 *
 * - Browser preview: the tool document is a blob built by runtime-document.ts
 *   and must stay in an opaque origin, so no allow-same-origin.
 * - Desktop: the tool is served from its own origin (app://tool-<id>.alp0tool),
 *   which is cross-origin from the toolbox UI. allow-same-origin only grants
 *   access to that isolated tool origin (native modules, fetch, storage),
 *   never to the toolbox origin.
 *
 * Neither mode gets allow-popups or top-navigation.
 */
export function runtimeSandbox(
  permissions: readonly string[],
  nativeOrigin = false,
): string {
  const flags = ["allow-scripts", "allow-forms", "allow-modals"];
  if (nativeOrigin) {
    flags.push("allow-same-origin");
  }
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
