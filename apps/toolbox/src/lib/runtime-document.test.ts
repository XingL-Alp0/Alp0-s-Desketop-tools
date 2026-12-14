// @vitest-environment happy-dom
// @vitest-environment-options {"settings":{"disableCSSFileLoading":true,"handleDisabledFileLoadingAsSuccess":true}}
import { describe, expect, it } from "vitest";
import {
  assertToolManifest,
  type ToolManifest,
  type ToolManifestInput,
} from "@alp0/tool-core";
import { buildRuntimeDocument } from "./runtime-document";

const encoder = new TextEncoder();

function makeManifest(overrides: Partial<ToolManifestInput> = {}): ToolManifest {
  return assertToolManifest({
    schemaVersion: 1,
    id: "runtime-test",
    name: "Runtime Test",
    version: "1.0.0",
    format: "zip",
    category: "developer",
    tags: ["test"],
    summary: "Runtime document test.",
    author: "Tester",
    license: "MIT",
    entry: "index.html",
    minToolboxVersion: "0.1.0",
    permissions: [],
    ...overrides,
  });
}

function parse(html: string): Document {
  return new DOMParser().parseFromString(html, "text/html");
}

function makeFiles(): Record<string, Uint8Array> {
  return {
    "index.html": encoder.encode(`<!doctype html>
<html lang="zh-CN">
  <head>
    <meta charset="utf-8">
    <meta http-equiv="Content-Security-Policy" content="default-src 'self'">
    <title>Runtime Test</title>
    <link rel="stylesheet" href="./styles/main.css">
    <script src="./scripts/app.js" defer></script>
    <script type="module" src="./scripts/module.js"></script>
  </head>
  <body>
    <img id="pic" src="./images/pic.png" srcset="./images/pic.png 1x, ./images/pic2.png 2x">
    <div id="styled" style="background-image: url('./images/pic.png')"></div>
    <script>window.inlineScriptPresent = true;</script>
  </body>
</html>`),
    "styles/main.css": encoder.encode(
      '@import "./theme.css";\nbody { background-image: url("../images/back.png"); }',
    ),
    "styles/theme.css": encoder.encode(
      '@font-face { font-family: "Demo"; src: url("../fonts/demo.woff2"); }',
    ),
    "scripts/app.js": encoder.encode('document.documentElement.dataset.app = "ready";'),
    "scripts/module.js": encoder.encode("export const loaded = true;"),
    "images/pic.png": new Uint8Array([1, 2, 3]),
    "images/pic2.png": new Uint8Array([4, 5, 6]),
    "images/back.png": new Uint8Array([7, 8, 9]),
    "fonts/demo.woff2": new Uint8Array([10, 11, 12]),
  };
}

describe("runtime document builder", () => {
  it("inlines local assets and injects a strict CSP + bridge in the right order", () => {
    const result = buildRuntimeDocument(makeManifest(), makeFiles());
    expect(result.warnings).toEqual([]);
    expect(result.html.startsWith("<!doctype html>")).toBe(true);
    const doc = parse(result.html);
    const headChildren = Array.from(doc.head.children);
    const charsetIndex = headChildren.findIndex((el) => el.matches("meta[charset]"));
    const cspIndex = headChildren.findIndex((el) =>
      el.matches('meta[http-equiv="Content-Security-Policy"]'),
    );
    const bridgeIndex = headChildren.findIndex((el) =>
      el.matches('script[data-alp0-runtime="bridge"]'),
    );
    expect(charsetIndex).toBe(0);
    expect(cspIndex).toBe(1);
    expect(bridgeIndex).toBe(2);
    const appScriptIndexInHead = headChildren.findIndex(
      (el) => el.tagName === "SCRIPT" && (el.textContent ?? "").includes("dataset.app"),
    );
    expect(appScriptIndexInHead).toBe(-1);

    expect(doc.querySelectorAll("meta[charset]")).toHaveLength(1);
    const cspMetas = doc.querySelectorAll('meta[http-equiv="Content-Security-Policy"]');
    expect(cspMetas).toHaveLength(1);
    const csp = cspMetas[0]!.getAttribute("content") ?? "";
    expect(csp).toContain("default-src 'none'");
    expect(csp).toContain("connect-src 'none'");
    expect(csp).toContain("script-src 'unsafe-inline'");
    expect(result.html).not.toContain("default-src 'self'");

    const bridge = doc.querySelector('script[data-alp0-runtime="bridge"]');
    expect(bridge?.textContent).toContain("alp0-tool-bridge-v1");
    expect(bridge?.textContent).toContain("read-file");

    expect(doc.querySelectorAll("script[src]")).toHaveLength(0);
    expect(doc.querySelectorAll('link[rel="stylesheet"]')).toHaveLength(0);
    const appScript = Array.from(doc.querySelectorAll("script")).find((script) =>
      (script.textContent ?? "").includes("dataset.app"),
    );
    expect(appScript?.parentElement?.tagName).toBe("BODY");
    expect(appScript?.hasAttribute("defer")).toBe(false);
    const moduleScript = Array.from(doc.querySelectorAll("script")).find((script) =>
      (script.textContent ?? "").includes("export const loaded"),
    );
    expect(moduleScript?.getAttribute("type")).toBe("module");

    const styles = Array.from(doc.querySelectorAll("style"));
    expect(styles).toHaveLength(1);
    const css = styles[0]!.textContent ?? "";
    expect(css).not.toContain("@import");
    expect(css).not.toContain("theme.css");
    expect(css).toContain("data:image/png;base64,");
    expect(css).toContain("data:font/woff2;base64,");

    const image = doc.querySelector("#pic");
    expect(image?.getAttribute("src")).toMatch(/^data:image\/png;base64,/);
    const srcset = image?.getAttribute("srcset") ?? "";
    expect(srcset.split("data:image/png;base64,").length - 1).toBe(2);
    expect(doc.querySelector("#styled")?.getAttribute("style")).toContain(
      "data:image/png;base64,",
    );
    expect(doc.body.textContent).toContain("window.inlineScriptPresent");
  });

  it("omits the runtime CSP when the tool declares network permission", () => {
    const files = {
      "index.html": encoder.encode(`<!doctype html>
<html>
  <head>
    <meta http-equiv="Content-Security-Policy" content="default-src 'self'">
    <link rel="stylesheet" href="https://cdn.example.test/style.css">
    <script src="https://cdn.example.test/app.js"></script>
    <script src="./local.js"></script>
  </head>
  <body>
    <img id="remote" src="https://cdn.example.test/pic.png">
    <img id="local" src="./pic.png">
  </body>
</html>`),
      "local.js": encoder.encode("window.localLoaded = true;"),
      "pic.png": new Uint8Array([1, 2, 3]),
    };
    const result = buildRuntimeDocument(
      makeManifest({ permissions: ["network"] }),
      files,
    );
    expect(result.warnings).toEqual([]);
    const doc = parse(result.html);
    expect(doc.querySelector('meta[http-equiv="Content-Security-Policy"]')).toBeNull();
    expect(doc.querySelector('link[rel="stylesheet"]')?.getAttribute("href")).toBe(
      "https://cdn.example.test/style.css",
    );
    const scripts = Array.from(doc.querySelectorAll("script"));
    expect(scripts.some((script) => script.getAttribute("src") === "https://cdn.example.test/app.js")).toBe(true);
    expect(scripts.some((script) => (script.textContent ?? "").includes("localLoaded"))).toBe(true);
    expect(doc.querySelector('script[data-alp0-runtime="bridge"]')).not.toBeNull();
    expect(doc.querySelector("#remote")?.getAttribute("src")).toBe(
      "https://cdn.example.test/pic.png",
    );
    expect(doc.querySelector("#local")?.getAttribute("src")).toMatch(
      /^data:image\/png;base64,/,
    );
  });

  it("warns about unsupported module dependencies and missing files", () => {
    const files = {
      "index.html": encoder.encode(`<!doctype html>
<html><head>
  <script type="module" src="./module.js"></script>
</head><body>
  <img src="./missing.png">
</body></html>`),
      "module.js": encoder.encode('import anything from "./dep.js";\nconsole.log(anything);'),
    };
    const result = buildRuntimeDocument(makeManifest(), files);
    expect(result.warnings.some((warning) => warning.includes("模块脚本"))).toBe(true);
    expect(result.warnings.some((warning) => warning.includes("未找到本地资源"))).toBe(true);
    const doc = parse(result.html);
    const moduleScript = Array.from(doc.querySelectorAll("script")).find((script) =>
      (script.textContent ?? "").includes("./dep.js"),
    );
    expect(moduleScript?.getAttribute("type")).toBe("module");
  });

  it("does not keep tool-provided meta refresh or base elements", () => {
    const files = {
      "index.html": encoder.encode(`<!doctype html>
<html><head>
  <base href="https://example.test/">
  <meta http-equiv="refresh" content="0;url=https://example.test/">
  <title>Redirecting</title>
</head><body>ok</body></html>`),
    };
    const result = buildRuntimeDocument(makeManifest(), files);
    const doc = parse(result.html);
    expect(doc.querySelector("base")).toBeNull();
    expect(doc.querySelector('meta[http-equiv="refresh"]')).toBeNull();
    expect(doc.querySelector('meta[http-equiv="Content-Security-Policy"]')).not.toBeNull();
  });
});
