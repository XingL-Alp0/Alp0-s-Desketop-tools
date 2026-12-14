"use strict";

// Builds a portable desktop folder from the locally installed Electron runtime.
// It intentionally avoids an extra packaging dependency: copy the Electron
// distribution, replace resources/app with this app, and drop the web build in.

const { access, cp, mkdir, rename, rm, writeFile } = require("node:fs/promises");
const { readFileSync } = require("node:fs");
const path = require("node:path");
const electronPath = require("electron");

const desktopDir = __dirname;
const workspace = path.resolve(desktopDir, "..", "..");
const webDist = path.resolve(workspace, "apps", "toolbox", "dist");
const releaseRoot = path.resolve(workspace, "release");
const electronDist = path.dirname(electronPath);
const version = JSON.parse(
  readFileSync(path.join(desktopDir, "package.json"), "utf8"),
).version;

function fail(message) {
  console.error(message);
  process.exitCode = 1;
}

async function exists(target) {
  try {
    await access(target);
    return true;
  } catch {
    return false;
  }
}

async function packageForWindowsOrLinux() {
  const targetDir = path.join(releaseRoot, `alp0-toolbox-${process.platform}-${process.arch}`);
  if (!targetDir.startsWith(`${releaseRoot}${path.sep}`)) {
    throw new Error("拒绝写入非 release 目录");
  }
  await rm(targetDir, { recursive: true, force: true });
  await mkdir(releaseRoot, { recursive: true });
  await cp(electronDist, targetDir, { recursive: true });

  const executableName = process.platform === "win32" ? "electron.exe" : "electron";
  const targetExecutable = process.platform === "win32" ? "Alp0 Toolbox.exe" : "alp0-toolbox";
  const executablePath = path.join(targetDir, executableName);
  if (!(await exists(executablePath))) {
    throw new Error(`未找到 Electron 可执行文件：${executablePath}`);
  }
  await rename(executablePath, path.join(targetDir, targetExecutable));

  const resourcesDir = path.join(targetDir, "resources");
  await rm(path.join(resourcesDir, "default_app.asar"), { force: true });

  const appDir = path.join(resourcesDir, "app");
  await mkdir(appDir, { recursive: true });
  await writeFile(
    path.join(appDir, "package.json"),
    `${JSON.stringify(
      {
        name: "alp0-toolbox",
        productName: "Alp0 Toolbox",
        version,
        private: true,
        main: "main.cjs",
      },
      null,
      2,
    )}\n`,
    "utf8",
  );
  await cp(path.join(desktopDir, "main.cjs"), path.join(appDir, "main.cjs"));
  await cp(path.join(desktopDir, "preload.cjs"), path.join(appDir, "preload.cjs"));
  await cp(path.join(desktopDir, "assets"), path.join(appDir, "assets"), { recursive: true });
  await cp(webDist, path.join(appDir, "web"), { recursive: true });

  console.log("桌面版目录已生成：");
  console.log(`  ${path.relative(workspace, targetDir)}`);
  console.log(`  可执行文件：${targetExecutable}`);
}

async function main() {
  if (process.platform === "darwin") {
    fail("当前打包脚本只生成 Windows / Linux 便携目录；macOS 请使用 Electron Forge 或 electron-builder。");
    return;
  }
  if (!(await exists(path.join(webDist, "index.html")))) {
    fail("未找到 apps/toolbox/dist/index.html，请先在仓库根目录运行 pnpm build。");
    return;
  }
  await packageForWindowsOrLinux();
}

main().catch((error) => {
  fail(error instanceof Error ? error.message : String(error));
});
