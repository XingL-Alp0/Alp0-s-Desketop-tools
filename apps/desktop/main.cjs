"use strict";

const { app, BrowserWindow, Menu, dialog, ipcMain, net, protocol, session, shell } = require("electron");
const { randomUUID } = require("node:crypto");
const fs = require("node:fs/promises");
const path = require("node:path");

const APP_SCHEME = "app";
const APP_HOST = "bundle";
const TOOL_HOST_SUFFIX = ".alp0tool";
const TOOL_RUNTIME_DIRECTORY = "tool-runtime";
const TOOL_CLEANUP_PATH = "/__alp0_cleanup__";
const TOOL_CLEANUP_HTML = `<!doctype html>
<html lang="en">
  <head><meta charset="utf-8"><title>Alp0 cleanup</title></head>
  <body>
    <script>
      (async () => {
        const token = new URLSearchParams(location.search).get("token") || "";
        let ok = true;
        try {
          localStorage.clear();
          sessionStorage.clear();
        } catch {
          ok = false;
        }
        try {
          const databases =
            typeof indexedDB.databases === "function" ? await indexedDB.databases() : [];
          for (const database of databases) {
            if (!database.name) continue;
            const deleted = await new Promise((resolve) => {
              const request = indexedDB.deleteDatabase(database.name);
              request.onsuccess = () => resolve(true);
              request.onerror = () => resolve(false);
              request.onblocked = () => resolve(false);
            });
            if (!deleted) ok = false;
          }
        } catch {
          ok = false;
        }
        try {
          for (const key of await caches.keys()) await caches.delete(key);
        } catch {}
        try {
          if (navigator.serviceWorker) {
            for (const registration of await navigator.serviceWorker.getRegistrations()) {
              await registration.unregister();
            }
          }
        } catch {}
        try {
          for (const part of document.cookie.split(";")) {
            const name = part.split("=")[0].trim();
            if (name) document.cookie = name + "=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/";
          }
        } catch {}
        parent.postMessage({ channel: "alp0-cleanup", token, ok }, "*");
      })();
    </script>
  </body>
</html>`;
const MAX_DOWNLOAD_BYTES = 72 * 1024 * 1024;
const MAX_TOOL_RUNTIME_BYTES = 220 * 1024 * 1024;
const MAX_TOOL_RUNTIME_FILES = 3000;
const TOOL_ID_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const TOOL_HOST_PATTERN = /^tool-([a-z0-9]+(?:-[a-z0-9]+)*)\.alp0tool$/;
const TOOL_PATH_PATTERN =
  /^(?!\/)(?!.*\\)(?!.*:)(?!.*\?)(?!.*#)(?!.*\/\/)(?!.*\/$)(?!.*(?:^|\/)\.{1,2}(?:\/|$))[^\u0000-\u001F]+$/u;

const mountedTools = new Map();
const pendingCleanups = new Map();
const toolOperationLocks = new Map();
let mainWindow = null;

protocol.registerSchemesAsPrivileged([
  {
    scheme: APP_SCHEME,
    privileges: {
      standard: true,
      secure: true,
      supportFetchAPI: true,
      corsEnabled: true,
      stream: true,
    },
  },
]);

const MIME_TYPES = {
  html: "text/html;charset=utf-8",
  htm: "text/html;charset=utf-8",
  xhtml: "application/xhtml+xml",
  js: "text/javascript;charset=utf-8",
  mjs: "text/javascript;charset=utf-8",
  cjs: "text/javascript;charset=utf-8",
  css: "text/css;charset=utf-8",
  json: "application/json;charset=utf-8",
  map: "application/json;charset=utf-8",
  webmanifest: "application/manifest+json;charset=utf-8",
  txt: "text/plain;charset=utf-8",
  md: "text/plain;charset=utf-8",
  csv: "text/csv;charset=utf-8",
  log: "text/plain;charset=utf-8",
  xml: "application/xml;charset=utf-8",
  svg: "image/svg+xml",
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  gif: "image/gif",
  webp: "image/webp",
  avif: "image/avif",
  ico: "image/x-icon",
  bmp: "image/bmp",
  woff: "font/woff",
  woff2: "font/woff2",
  ttf: "font/ttf",
  otf: "font/otf",
  eot: "application/vnd.ms-fontobject",
  wasm: "application/wasm",
  mp3: "audio/mpeg",
  wav: "audio/wav",
  ogg: "audio/ogg",
  oga: "audio/ogg",
  m4a: "audio/mp4",
  flac: "audio/flac",
  mp4: "video/mp4",
  webm: "video/webm",
  ogv: "video/ogg",
  mov: "video/quicktime",
  pdf: "application/pdf",
  zip: "application/zip",
};

function webDistDirectory() {
  if (process.env.ALP0_WEB_DIST) {
    return path.resolve(process.env.ALP0_WEB_DIST);
  }
  if (app.isPackaged) {
    return path.join(__dirname, "web");
  }
  return path.resolve(__dirname, "..", "toolbox", "dist");
}

function toolRuntimeRoot() {
  return path.join(app.getPath("userData"), TOOL_RUNTIME_DIRECTORY);
}

function toolHostname(toolId) {
  return `tool-${toolId}${TOOL_HOST_SUFFIX}`;
}

function toolOrigin(toolId) {
  return `${APP_SCHEME}://${toolHostname(toolId)}`;
}

function toolIdFromHostname(hostname) {
  const match = TOOL_HOST_PATTERN.exec(hostname);
  return match ? match[1] : null;
}

function contentTypeForPath(filePath) {
  const extension = path.extname(filePath).slice(1).toLowerCase();
  return MIME_TYPES[extension] ?? "application/octet-stream";
}

function textResponse(status, message) {
  return new Response(message, {
    status,
    headers: {
      "Content-Type": "text/plain;charset=utf-8",
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}

function parseRangeHeader(header, size) {
  const match = /^bytes=(\d*)-(\d*)$/.exec(header.trim());
  if (!match) {
    return null;
  }
  const startText = match[1];
  const endText = match[2];
  if (startText === "" && endText === "") {
    return null;
  }
  let start;
  let end;
  if (startText === "") {
    const suffix = Number(endText);
    if (!Number.isSafeInteger(suffix) || suffix <= 0) {
      return null;
    }
    start = Math.max(0, size - suffix);
    end = size - 1;
  } else {
    start = Number(startText);
    end = endText === "" ? size - 1 : Math.min(Number(endText), size - 1);
  }
  if (
    !Number.isSafeInteger(start) ||
    !Number.isSafeInteger(end) ||
    start < 0 ||
    end < start ||
    start >= size
  ) {
    return null;
  }
  return { start, end };
}

function toolContentSecurityPolicy(toolId) {
  const origin = toolOrigin(toolId);
  return [
    `default-src ${origin} 'self' data: blob: 'unsafe-inline' 'unsafe-eval' 'wasm-unsafe-eval'`,
    `connect-src ${origin} 'self' data: blob:`,
    `form-action ${origin}`,
    `base-uri ${origin}`,
    "object-src 'none'",
    `frame-src ${origin} 'self' data: blob:`,
    `worker-src ${origin} 'self' blob:`,
  ].join("; ");
}

function queueToolOperation(toolId, operation) {
  const previous = toolOperationLocks.get(toolId) ?? Promise.resolve();
  const current = previous.catch(() => undefined).then(operation);
  const tail = current.catch(() => undefined);
  toolOperationLocks.set(toolId, tail);
  void tail.finally(() => {
    if (toolOperationLocks.get(toolId) === tail) {
      toolOperationLocks.delete(toolId);
    }
  });
  return current;
}

function isTrustedAppSender(event) {
  return (event.senderFrame?.url ?? "").startsWith(`${APP_SCHEME}://${APP_HOST}/`);
}

/**
 * Chromium partitions storage inside the app by the top-level site. The tool
 * iframe lives under app://bundle, so a top-level window on the tool origin
 * cannot see (or clear) that partition. Load a tiny cleanup page as a child
 * frame of the app window instead, and let it clear its own origin storage.
 */
async function clearToolOriginStorage(toolId) {
  if (!mainWindow || mainWindow.isDestroyed() || mainWindow.webContents.isDestroyed()) {
    throw new Error("无法清理工具本地数据，请稍后重试。");
  }
  const token = randomUUID();
  pendingCleanups.set(token, toolId);
  const cleanupUrl = `${toolOrigin(toolId)}${TOOL_CLEANUP_PATH}?token=${encodeURIComponent(token)}`;
  const script = `(async () => {
    const iframe = document.createElement("iframe");
    iframe.hidden = true;
    iframe.setAttribute("sandbox", "allow-scripts allow-same-origin");
    iframe.src = ${JSON.stringify(cleanupUrl)};
    try {
      return await new Promise((resolve) => {
        const timeout = setTimeout(() => {
          window.removeEventListener("message", onMessage);
          resolve({ ok: false, token: ${JSON.stringify(token)} });
        }, 5000);
        function onMessage(event) {
          if (event.source !== iframe.contentWindow) return;
          if (
            !event.data ||
            event.data.channel !== "alp0-cleanup" ||
            event.data.token !== ${JSON.stringify(token)}
          ) {
            return;
          }
          clearTimeout(timeout);
          window.removeEventListener("message", onMessage);
          resolve(event.data);
        }
        window.addEventListener("message", onMessage);
        document.documentElement.appendChild(iframe);
      });
    } finally {
      iframe.remove();
    }
  })()`;

  let result;
  try {
    try {
      result = await mainWindow.webContents.executeJavaScript(script, true);
    } catch {
      throw new Error("无法清理工具本地数据，请稍后重试。");
    }
  } finally {
    pendingCleanups.delete(token);
  }
  if (!result || result.ok !== true || result.token !== token) {
    throw new Error("无法清理工具本地数据，请稍后重试。");
  }
}

async function serveToolFile(request, url, toolId) {
  if (request.method !== "GET" && request.method !== "HEAD") {
    return textResponse(405, "Method Not Allowed");
  }
  const mounted = mountedTools.get(toolId);
  if (!mounted) {
    return textResponse(404, "Tool runtime is not mounted");
  }

  let relativePath;
  try {
    relativePath = decodeURIComponent(url.pathname);
  } catch {
    return textResponse(400, "Bad Request");
  }
  if (relativePath === "/" || relativePath === "") {
    relativePath = `/${mounted.entry}`;
  }

  const filePath = path.resolve(mounted.directory, `.${relativePath}`);
  if (
    filePath !== mounted.directory &&
    !filePath.startsWith(`${mounted.directory}${path.sep}`)
  ) {
    return textResponse(403, "Forbidden");
  }

  let data;
  try {
    data = await fs.readFile(filePath);
  } catch {
    return textResponse(404, "Not Found");
  }

  const contentType = contentTypeForPath(filePath);
  const headers = {
    "Content-Type": contentType,
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
    "Accept-Ranges": "bytes",
  };
  if (!mounted.network) {
    // Also sent on script responses so dedicated workers inherit the same policy.
    headers["Content-Security-Policy"] = toolContentSecurityPolicy(toolId);
  }

  const rangeHeader = request.headers.get("range");
  if (rangeHeader) {
    const range = parseRangeHeader(rangeHeader, data.byteLength);
    if (!range) {
      return new Response(null, {
        status: 416,
        headers: {
          ...headers,
          "Content-Range": `bytes */${data.byteLength}`,
        },
      });
    }
    const chunk = data.subarray(range.start, range.end + 1);
    return new Response(request.method === "HEAD" ? null : chunk, {
      status: 206,
      headers: {
        ...headers,
        "Content-Range": `bytes ${range.start}-${range.end}/${data.byteLength}`,
        "Content-Length": String(chunk.byteLength),
      },
    });
  }

  return new Response(request.method === "HEAD" ? null : data, {
    status: 200,
    headers: { ...headers, "Content-Length": String(data.byteLength) },
  });
}

function registerAppProtocol(webDist) {
  protocol.handle(APP_SCHEME, async (request) => {
    let url;
    try {
      url = new URL(request.url);
    } catch {
      return textResponse(400, "Bad Request");
    }

    if (url.hostname === APP_HOST) {
      if (request.method !== "GET" && request.method !== "HEAD") {
        return textResponse(405, "Method Not Allowed");
      }
      let relativePath;
      try {
        relativePath = decodeURIComponent(url.pathname);
      } catch {
        return textResponse(400, "Bad Request");
      }
      if (relativePath === "/" || relativePath === "") {
        relativePath = "/index.html";
      }
      const filePath = path.resolve(webDist, `.${relativePath}`);
      if (filePath !== webDist && !filePath.startsWith(`${webDist}${path.sep}`)) {
        return textResponse(403, "Forbidden");
      }
      try {
        const data = await fs.readFile(filePath);
        return new Response(request.method === "HEAD" ? null : data, {
          headers: {
            "Content-Type": contentTypeForPath(filePath),
            "Cache-Control": "no-store",
            "X-Content-Type-Options": "nosniff",
            "Content-Length": String(data.byteLength),
          },
        });
      } catch {
        return textResponse(404, "Not Found");
      }
    }

    const toolId = toolIdFromHostname(url.hostname);
    if (toolId) {
      if (url.pathname === TOOL_CLEANUP_PATH) {
        if (request.method !== "GET" && request.method !== "HEAD") {
          return textResponse(405, "Method Not Allowed");
        }
        const token = url.searchParams.get("token") ?? "";
        if (!token || pendingCleanups.get(token) !== toolId) {
          return textResponse(404, "Not Found");
        }
        return new Response(request.method === "HEAD" ? null : TOOL_CLEANUP_HTML, {
          headers: {
            "Content-Type": "text/html;charset=utf-8",
            "Cache-Control": "no-store",
            "X-Content-Type-Options": "nosniff",
          },
        });
      }
      return serveToolFile(request, url, toolId);
    }
    return textResponse(404, "Not Found");
  });
}

function isAllowedReleaseAssetUrl(rawUrl) {
  let url;
  try {
    url = new URL(rawUrl);
  } catch {
    return false;
  }
  if (url.protocol !== "https:" || url.username || url.password || url.port) {
    return false;
  }
  if (
    url.hostname === "github.com" &&
    /^\/[^/]+\/[^/]+\/releases\/download\//.test(url.pathname)
  ) {
    return true;
  }
  return (
    url.hostname === "api.github.com" &&
    /^\/repos\/[^/]+\/[^/]+\/releases\/assets\/\d+$/.test(url.pathname)
  );
}

function normalizeMountPayload(payload) {
  if (!payload || typeof payload !== "object") {
    throw new Error("无效的工具运行参数。");
  }
  const { id, entry, permissions, files } = payload;
  if (typeof id !== "string" || id.length < 2 || id.length > 48 || !TOOL_ID_PATTERN.test(id)) {
    throw new Error("无效的工具 ID。");
  }
  if (
    typeof entry !== "string" ||
    entry.length > 240 ||
    !entry.endsWith(".html") ||
    !TOOL_PATH_PATTERN.test(entry)
  ) {
    throw new Error("无效的工具入口文件。");
  }
  if (!Array.isArray(files) || files.length === 0 || files.length > MAX_TOOL_RUNTIME_FILES) {
    throw new Error("工具文件数量无效。");
  }

  const seen = new Set();
  let totalBytes = 0;
  let hasEntry = false;
  const normalizedFiles = files.map((file) => {
    if (!file || typeof file !== "object") {
      throw new Error("工具文件格式无效。");
    }
    const filePath = file.path;
    if (
      typeof filePath !== "string" ||
      filePath.length > 240 ||
      !TOOL_PATH_PATTERN.test(filePath)
    ) {
      throw new Error("工具包含不安全的文件路径。");
    }
    if (seen.has(filePath)) {
      throw new Error("工具包含重复的文件路径。");
    }
    if (!ArrayBuffer.isView(file.data)) {
      throw new Error("工具文件内容格式无效。");
    }
    totalBytes += file.data.byteLength;
    if (totalBytes > MAX_TOOL_RUNTIME_BYTES) {
      throw new Error("工具文件总大小超过限制。");
    }
    seen.add(filePath);
    if (filePath === entry) {
      hasEntry = true;
    }
    return { path: filePath, data: file.data };
  });
  if (!hasEntry) {
    throw new Error("入口文件不在工具包中。");
  }

  return {
    id,
    entry,
    network: Array.isArray(permissions) && permissions.includes("network"),
    files: normalizedFiles,
  };
}

function registerIpc() {
  ipcMain.handle("alp0:download-release-asset", async (event, rawUrl) => {
    if (!isTrustedAppSender(event)) {
      throw new Error("不接受的调用来源。");
    }
    if (typeof rawUrl !== "string" || !isAllowedReleaseAssetUrl(rawUrl)) {
      throw new Error("只允许下载 GitHub Releases 资源。");
    }

    let response;
    try {
      response = await net.fetch(rawUrl, { redirect: "follow" });
    } catch {
      throw new Error("无法连接 GitHub，请检查网络后重试。");
    }
    if (!response.ok) {
      throw new Error(
        response.status === 404
          ? "Release 资源不存在，可能已被作者删除或替换。"
          : `下载工具资源失败（HTTP ${response.status}）。`,
      );
    }
    const declaredLength = Number(response.headers.get("content-length"));
    if (Number.isFinite(declaredLength) && declaredLength > MAX_DOWNLOAD_BYTES) {
      throw new Error("Release 资源体积超过限制。");
    }
    let buffer;
    try {
      buffer = await response.arrayBuffer();
    } catch {
      throw new Error("下载工具资源时连接中断，请重试。");
    }
    if (buffer.byteLength > MAX_DOWNLOAD_BYTES) {
      throw new Error("Release 资源体积超过限制。");
    }
    return new Uint8Array(buffer);
  });

  ipcMain.handle("alp0:mount-tool", async (event, payload) => {
    if (!isTrustedAppSender(event)) {
      throw new Error("不接受的调用来源。");
    }
    const normalized = normalizeMountPayload(payload);
    return queueToolOperation(normalized.id, async () => {
      const runtimeRoot = toolRuntimeRoot();
      await fs.mkdir(runtimeRoot, { recursive: true });
      const targetDirectory = path.join(runtimeRoot, normalized.id);
      const temporaryDirectory = path.join(
        runtimeRoot,
        `.${normalized.id}.${randomUUID()}.tmp`,
      );
      let temporaryExists = false;
      try {
        await fs.mkdir(temporaryDirectory, { recursive: true });
        temporaryExists = true;
        for (const file of normalized.files) {
          const destination = path.resolve(temporaryDirectory, file.path);
          if (
            destination !== temporaryDirectory &&
            !destination.startsWith(`${temporaryDirectory}${path.sep}`)
          ) {
            throw new Error("工具包含不安全的文件路径。");
          }
          await fs.mkdir(path.dirname(destination), { recursive: true });
          await fs.writeFile(destination, file.data);
        }
        await fs.rm(targetDirectory, { recursive: true, force: true });
        await fs.rename(temporaryDirectory, targetDirectory);
        temporaryExists = false;
        mountedTools.set(normalized.id, {
          directory: targetDirectory,
          entry: normalized.entry,
          network: normalized.network,
        });
        return true;
      } catch (error) {
        if (temporaryExists) {
          await fs.rm(temporaryDirectory, { recursive: true, force: true }).catch(() => undefined);
        }
        throw error instanceof Error ? error : new Error(String(error));
      }
    });
  });

  ipcMain.handle("alp0:delete-tool", async (event, toolId) => {
    if (!isTrustedAppSender(event)) {
      throw new Error("不接受的调用来源。");
    }
    if (
      typeof toolId !== "string" ||
      toolId.length < 2 ||
      toolId.length > 48 ||
      !TOOL_ID_PATTERN.test(toolId)
    ) {
      throw new Error("无效的工具 ID。");
    }
    return queueToolOperation(toolId, async () => {
      await clearToolOriginStorage(toolId);
      mountedTools.delete(toolId);
      await fs.rm(path.join(toolRuntimeRoot(), toolId), { recursive: true, force: true });
      return true;
    });
  });
}

function buildMenu() {
  const isMac = process.platform === "darwin";
  const template = [
    ...(isMac ? [{ role: "appMenu" }] : []),
    {
      label: "文件",
      submenu: [
        { role: "close", label: "关闭窗口" },
        ...(isMac ? [] : [{ type: "separator" }, { role: "quit", label: "退出" }]),
      ],
    },
    {
      label: "编辑",
      submenu: [
        { role: "undo", label: "撤销" },
        { role: "redo", label: "重做" },
        { type: "separator" },
        { role: "cut", label: "剪切" },
        { role: "copy", label: "复制" },
        { role: "paste", label: "粘贴" },
        { role: "selectAll", label: "全选" },
      ],
    },
    {
      label: "视图",
      submenu: [
        { role: "reload", label: "重新加载" },
        { role: "forceReload", label: "强制重新加载" },
        { role: "toggleDevTools", label: "开发者工具" },
        { type: "separator" },
        { role: "resetZoom", label: "实际大小" },
        { role: "zoomIn", label: "放大" },
        { role: "zoomOut", label: "缩小" },
        { type: "separator" },
        { role: "togglefullscreen", label: "切换全屏" },
      ],
    },
    ...(isMac
      ? [{ role: "windowMenu" }]
      : [{ label: "窗口", submenu: [{ role: "minimize", label: "最小化" }] }]),
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1440,
    height: 960,
    minWidth: 960,
    minHeight: 640,
    show: false,
    backgroundColor: "#f2f0e9",
    title: "Alp0 工具箱",
    icon: path.join(__dirname, "assets", "icon.png"),
    webPreferences: {
      preload: path.join(__dirname, "preload.cjs"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  mainWindow.once("ready-to-show", () => {
    mainWindow?.show();
  });

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//i.test(url)) {
      void shell.openExternal(url);
    }
    return { action: "deny" };
  });

  mainWindow.webContents.on("will-navigate", (event, url) => {
    if (url.startsWith(`${APP_SCHEME}://${APP_HOST}/`)) {
      return;
    }
    event.preventDefault();
    if (/^https?:\/\//i.test(url)) {
      void shell.openExternal(url);
    }
  });

  // Tool iframes must never navigate back into the application's own origin.
  mainWindow.webContents.on("will-frame-navigate", (event) => {
    if (!event.isMainFrame && event.url.startsWith(`${APP_SCHEME}://${APP_HOST}/`)) {
      event.preventDefault();
    }
  });

  mainWindow.on("closed", () => {
    mainWindow = null;
  });

  void mainWindow.loadURL(`${APP_SCHEME}://${APP_HOST}/`);
}

app.whenReady().then(async () => {
  const webDist = webDistDirectory();
  try {
    await fs.access(path.join(webDist, "index.html"));
  } catch {
    dialog.showErrorBox(
      "Alp0 工具箱",
      "未找到网页构建产物。\n\n请在项目根目录运行 pnpm build，或直接运行 pnpm desktop（会先构建再启动）。",
    );
    app.quit();
    return;
  }

  registerAppProtocol(webDist);
  registerIpc();
  buildMenu();

  const clipboardPermissions = new Set([
    "clipboard-read",
    "clipboard-sanitized-write",
    "clipboard-write",
  ]);
  session.defaultSession.setPermissionRequestHandler((_webContents, permission, callback) => {
    callback(clipboardPermissions.has(permission));
  });
  session.defaultSession.setPermissionCheckHandler((_webContents, permission) =>
    clipboardPermissions.has(permission),
  );

  createWindow();

  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") {
    app.quit();
  }
});
