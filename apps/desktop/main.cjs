"use strict";

const { app, BrowserWindow, Menu, dialog, ipcMain, net, protocol, session, shell } = require("electron");
const fs = require("node:fs/promises");
const path = require("node:path");

const APP_SCHEME = "app";
const APP_HOST = "bundle";
const MAX_DOWNLOAD_BYTES = 72 * 1024 * 1024;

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
  js: "text/javascript;charset=utf-8",
  mjs: "text/javascript;charset=utf-8",
  css: "text/css;charset=utf-8",
  json: "application/json;charset=utf-8",
  map: "application/json;charset=utf-8",
  svg: "image/svg+xml",
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  gif: "image/gif",
  webp: "image/webp",
  ico: "image/x-icon",
  woff: "font/woff",
  woff2: "font/woff2",
  ttf: "font/ttf",
  txt: "text/plain;charset=utf-8",
  wasm: "application/wasm",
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

function contentTypeForPath(filePath) {
  const extension = path.extname(filePath).slice(1).toLowerCase();
  return MIME_TYPES[extension] ?? "application/octet-stream";
}

function registerAppProtocol(webDist) {
  protocol.handle(APP_SCHEME, async (request) => {
    if (request.method !== "GET") {
      return new Response("Method Not Allowed", { status: 405 });
    }
    let url;
    try {
      url = new URL(request.url);
    } catch {
      return new Response("Bad Request", { status: 400 });
    }
    if (url.hostname !== APP_HOST) {
      return new Response("Not Found", { status: 404 });
    }

    let relativePath;
    try {
      relativePath = decodeURIComponent(url.pathname);
    } catch {
      return new Response("Bad Request", { status: 400 });
    }
    if (relativePath === "/" || relativePath === "") {
      relativePath = "/index.html";
    }
    const filePath = path.resolve(webDist, `.${relativePath}`);
    if (filePath !== webDist && !filePath.startsWith(`${webDist}${path.sep}`)) {
      return new Response("Forbidden", { status: 403 });
    }

    try {
      const data = await fs.readFile(filePath);
      return new Response(data, {
        headers: {
          "Content-Type": contentTypeForPath(filePath),
          "Cache-Control": "no-store",
          "X-Content-Type-Options": "nosniff",
        },
      });
    } catch {
      return new Response("Not Found", { status: 404 });
    }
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

function registerIpc() {
  ipcMain.handle("alp0:download-release-asset", async (event, rawUrl) => {
    const senderUrl = event.senderFrame?.url ?? "";
    if (!senderUrl.startsWith("app://bundle/")) {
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
