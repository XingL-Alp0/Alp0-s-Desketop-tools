# Alp0 工具箱

> 默认不内置任何工具。工具从 GitHub Releases 发现、下载和更新，也可以从本地 ZIP / HTML 导入。

![默认打开时的空工具箱](docs/assets/app-empty.png)

*首次打开：工具箱是空的。只有你安装 Release 工具或导入本地文件后，工具才会出现。*

Alp0 工具箱是一个本地优先、由 Release 驱动的桌面工具管理器：界面使用 React 19 + TypeScript + Vite，
桌面外壳使用 Electron 45。工具源和发布流程都在这个仓库里；工具默认从
[`XingL-Alp0/Alp0-s-Desketop-tools`](https://github.com/XingL-Alp0/Alp0-s-Desketop-tools)
的 Releases 获取。当前已发布两个工具；新安装的应用仍不内置工具，可从「发现工具」同步并安装，或导入本地文件。

## 功能

- **零内置工具**：应用包里没有任何默认工具、示例工具或占位工具。
- **Release 工具商店**：读取配置仓库的 Releases，按规范校验后展示分类、标签、版本、大小与权限声明，
  支持安装和更新。桌面端由 Electron 主进程下载资产，避开浏览器对 GitHub Release 资源的 CORS 限制。
- **桌面外壳**：同一套 React 界面运行在 Electron 窗口中，通过 preload 暴露最小化的原生下载、工具挂载和
  存储清理桥；渲染进程保持 `contextIsolation`、`nodeIntegration: false` 和 sandbox。
- **ZIP / HTML 导入**：支持 `.zip`、`.html`、`.htm`。文件缺少元数据时，导入对话框会生成草稿并让你补全，
  补全后才写入工具库。
- **工具规范 v1**：统一的 `tool.json` schema、9 个分类、检索标签、SemVer、权限、入口路径与大小限制；
  同时提供 HTML 内嵌元数据格式和 JSON Schema。
- **按分类发布**：Git tag 采用 `tool/<category>/<id>@v<version>`，Release 标题和 manifest 都携带分类；
  工具另有 1–8 个检索标签。
- **隔离运行**：桌面版为每个工具分配独立源 `app://tool-<id>.alp0tool`（与工具箱的 `app://bundle` 跨源），
  工具仍运行在 sandbox iframe 中，不能读取工具箱或其他工具的本地数据、父页面 DOM；浏览器预览降级为
  无存储的 opaque Blob 文档。
- **完整 Web 能力**：桌面版直接按原始文件提供工具包，支持相对 ES module / 动态 import、`fetch` / XHR、
  动态插入脚本/样式/图片、Web Worker 与包内子页面。每个工具拥有自己的 localStorage、sessionStorage、
  IndexedDB：跨更新和重启保留，移除工具时清理。
- **离线友好的运行方式**：桌面版直接提供包内文件，不依赖网络；浏览器预览把样式、脚本、图片和字体整理为
  自包含文档，相对 `fetch` 通过受控本地 bridge 读取。
- **可选网络权限**：声明 `network` 才允许外部请求与远程资源；桌面版通过响应头 CSP、浏览器预览通过
  `<head>` CSP 限制网络 API 与远程资源加载。
- **为移动端预留**：规范、版本、Release 解析与打包逻辑位于独立的 `@alp0/tool-core`，不依赖 DOM/Node。
- **响应式界面**：从左到右的桌面布局与可折叠侧栏的移动端布局。

## 界面预览

| 我的工具（演示数据） | 导入工具 |
| --- | --- |
| ![我的工具界面](docs/assets/app-library.png) | ![导入工具对话框](docs/assets/app-import.png) |

> 上面两张图使用测试夹具生成，只用于展示界面；应用自身不包含这些工具。

## 快速开始

环境要求：Node.js ≥ 22.12，pnpm（`package.json` 声明 `pnpm@12.4.2`）。

```powershell
pnpm install
pnpm desktop
```

`pnpm desktop` 会先构建 React 界面，再启动 Electron 桌面应用，这是能够从 GitHub Releases 安装工具的完整模式。
首次 `pnpm install` 会下载 Electron 二进制文件。

只修改界面时，可以用浏览器预览：

```powershell
pnpm dev
```

打开终端提示的 `http://127.0.0.1:5173/`。

```powershell
pnpm build      # 生产构建，输出到 apps/toolbox/dist/
pnpm preview    # 预览构建产物，默认 http://127.0.0.1:4173/
pnpm check      # typecheck + 单元测试 + 构建 + 校验 tools/
pnpm package:desktop  # 生成便携桌面目录 release/alp0-toolbox-<platform>-<arch>/
```

`pnpm package:desktop` 会把已安装的 Electron 运行时、桌面主进程和 Web 构建复制到 `release/` 下的便携目录，
在当前 Windows 环境可直接运行其中的 `Alp0 Toolbox.exe`。当前不包含安装器（NSIS/MSIX）和代码签名；
macOS 请使用 Electron Forge/electron-builder 等工具另行打包。

> **浏览器预览与桌面版的区别**
>
> GitHub 的 Release 下载地址不会返回浏览器可用的跨域响应头（`Access-Control-Allow-Origin`）。
> 因此浏览器页面无法直接读取 Release 资产：`pnpm dev` / `pnpm preview` 可以浏览目录、查看工具信息、
> 本地导入和运行工具，但点击「安装」会提示改用桌面版。Electron 主进程通过系统网络栈下载资产，
> 再通过 IPC 把字节交给渲染进程，所以 `pnpm desktop` 的安装/更新流程完整可用。

首次打开后：

1. **发现工具**：工具箱会自动同步默认仓库的 Releases；空仓库会显示空状态。也可以点「同步」手动刷新。
2. **安装工具**：在桌面版「发现工具」中点击「安装」，下载的包会在本地再次校验后才写入 IndexedDB。
3. **导入工具**：点击右上角「导入」或空状态里的「导入本地文件」，选择 ZIP / HTML。
4. **打开工具**：在「我的工具」中点击「打开」，工具会在独立沙箱里运行；右上角可重新加载，左上角返回列表。
5. **更新/移除**：有新版本时卡片出现「更新」；垃圾桶按钮可从本机移除，不影响 GitHub Release。

「设置」可以修改工具仓库地址、填写只读 GitHub Token（提高 GitHub API 速率限制，仅存储在浏览器本地）、
同步目录、清除目录缓存或清空本机已安装工具。

## 工具规范摘要

完整规范见 [`docs/tool-spec.md`](docs/tool-spec.md)，JSON Schema 见
[`packages/tool-core/schema/tool.schema.json`](packages/tool-core/schema/tool.schema.json)。

### 两种格式

| 格式 | 内容 | 发布资源 |
| --- | --- | --- |
| `html` | 单个自包含 HTML，元数据写在 `<script id="alp0-tool-manifest" type="application/json">` 中 | `<id>-<version>.html` |
| `zip` | 根目录 `tool.json` + 入口 HTML + 资源文件 | `<id>-<version>.zip` |

元数据核心字段：

```json
{
  "schemaVersion": 1,
  "id": "json-formatter",
  "name": "JSON 格式化",
  "version": "1.2.0",
  "format": "zip",
  "category": "developer",
  "tags": ["json", "formatter"],
  "summary": "格式化、压缩并校验 JSON。",
  "author": "Alp0",
  "license": "MIT",
  "entry": "index.html",
  "minToolboxVersion": "0.1.0",
  "permissions": []
}
```

分类 ID：`developer`、`text`、`media`、`productivity`、`utility`、`security`、`education`、
`lifestyle`、`other`。每个工具只能属于一个分类。

权限：`network`、`downloads`、`clipboard-read`、`clipboard-write`。

### 发布约定

每个工具版本一个 Release：

```text
tag:    tool/developer/json-formatter@v1.2.0
title:  [开发工具] JSON 格式化 v1.2.0
assets: json-formatter-1.2.0.zip
        json-formatter-1.2.0.tool.json
```

Release 正文包含一个由发布脚本生成的隐藏 manifest 标记。工具箱只接受带有该标记、标签与资源名一致的
Release。GitHub Releases 本身没有 label 字段，所以“分类标签”落在 Git tag、Release 标题与 manifest 中，
检索标签则是 manifest 的 `tags`。

### 运行时能力与限制

**桌面版（`pnpm desktop`，完整能力）**

- 每个工具使用稳定独立源：`app://tool-<id>.alp0tool`。打开工具时，主进程把包文件挂载到
  `userData/tool-runtime/<id>`，之后按 URL 原始路径提供；HTML 不会再被内联改写。
- 支持相对路径资源、ES module 与动态 import（bare import 请使用 import map 或预先打包）、
  `fetch` / `XMLHttpRequest`、动态创建的 `<script>` / `<link>` / `<img>`、Web Worker、包内子页面。
- 存储：`localStorage`、`sessionStorage`、`IndexedDB` 均按工具源隔离并持久化；工具更新保留数据，
  移除工具或清空工具时会清理该工具的存储。
- 未声明 `network` 时，主进程给工具响应下发 CSP，只允许工具自身源、`data:` 和 `blob:`；
  外部脚本、样式、图片、字体、媒体以及 `fetch` / XHR / WebSocket 等连接都会被阻止。
- **当前不支持**：`app://` 自定义源的 cookie 持久化；Service Worker 暂未启用。
  Cookie 场景请改用 localStorage / IndexedDB。

**浏览器预览（`pnpm dev` / `pnpm preview`，降级模式）**

- 工具只能是 opaque origin 的自包含文档：没有本地存储，资源由运行时静态内联。
- 支持本地样式/脚本/图片内联和 `fetch("./path")` bridge；不支持 ES module、动态 import、动态插入的本地资源、
  XHR 读取包内文件、Web Worker 与存储 API。
- 不能直接下载 GitHub Release 资产。要体验完整运行时能力，请使用桌面版。

两种模式都不允许工具读取工具箱或其他工具的数据。未声明 `network` 时可以阻止脚本网络 API 与远程资源加载，
但浏览器不能可移植地禁止页面导航本身；只应安装/导入你信任的工具。详见
[工具规范](docs/tool-spec.md) 与 [架构说明](docs/architecture.md)。

## 制作与发布工具

仓库当前包含三个工具源，放在 `tools/`：

- `tools/malody-4k-v3-acc/`：Malody 4K V3 段位 ACC 计算器；
- `tools/checkin-reminder-stats/`：签到提醒统计；
- `tools/tier-list-maker/`：自定义分级、拖拽卡片并导出图片的排名板。

`tools/` 只放源目录，`templates/` 放可复制的模板；应用 bundler 不会扫描或打包它们，只有发布后的 Release
才会出现在「发现工具」中。

```powershell
# 1. 从模板创建源目录（目录名必须等于 manifest.id）
Copy-Item -Recurse templates/zip-tool tools/my-tool
# 编辑 tools/my-tool/tool.json 与页面文件，然后：

pnpm validate:tools
pnpm build:tools
pnpm publish:tool -- --tool my-tool --dry-run
```

正式发布有两种方式：

1. **GitHub Actions（推荐）**：在仓库的 **Actions → Publish tool → Run workflow** 中填写工具目录名。
2. **本地命令行**：设置 `GITHUB_TOKEN` 后运行 `pnpm publish:tool -- --tool my-tool`。

写权限 Token 不要填写到工具箱「设置」页；那里只应放只读 Token。详细步骤、Token 权限与常见问题见
[`docs/publishing.md`](docs/publishing.md) 和 [`.github/workflows/publish-tool.yml`](.github/workflows/publish-tool.yml)。

## 项目结构

```text
apps/toolbox/              React 工具箱界面
  src/lib/                 GitHub、本地存储、导入表单、运行文档构建、bridge 协议
  src/hooks/               路由、目录与已安装状态
  src/components/          卡片、侧栏、顶栏、导入对话框等
  src/pages/               我的工具 / 发现 / 设置 / 工具运行
apps/desktop/              Electron 主进程、preload 与原生 Release 下载桥
packages/tool-core/        平台无关规范层：schema、SemVer、打包、Release 解析、JSON Schema
scripts/                   校验、构建、发布 CLI
templates/                 HTML 与 ZIP 工具模板
tools/                     工具源（当前：Malody ACC、签到提醒统计、排名板）
docs/                      工具规范、发布流程、架构说明、截图
.github/workflows/         CI 与手动发布工作流
```

## 校验与测试

```powershell
pnpm typecheck
pnpm test
pnpm build
pnpm validate:tools
```

当前单元测试覆盖：

- 核心包：manifest、SemVer、Base64、HTML 元数据、Release 解析与最新版本选择、ZIP/HTML 产物与路径安全；
- 应用：导入表单预填与校验、支持工具版本检查、运行文档构建器（资源内联、CSP、bridge 注入、顺序/警告）、
  桌面下载桥、工具源挂载/删除桥、独立源 sandbox 与 Release 包一致性校验、格式化、搜索、分类计数与路由辅助函数。

浏览器流程（导入 ZIP/HTML、缺少元数据补全、iframe 沙箱、本地 fetch bridge、模拟 Release 的安装与更新）
已在 Edge Chromium 中做过手动/脚本化验证；Electron 验证了原生下载桥、独立工具源、ES module 与动态 import、
fetch/XHR、动态资源、Worker、localStorage/sessionStorage/IndexedDB、CSP、跨重启持久化和移除工具后的存储清理。
这些端到端脚本不包含在默认 `pnpm test` 中。CI 会跳过 Electron 二进制下载，只做类型检查、单测与 Web 构建。

## 移动端规划

当前实现了 Web 界面与 Electron 桌面端，**尚未实现 Android / HarmonyOS 原生端**。后续计划：

- 复用 `@alp0/tool-core` 的 manifest、版本、Release、打包与校验规则；
- 工具格式保持 ZIP / HTML，在 Android WebView / HarmonyOS `Web` 组件中运行；
- 为每个工具提供独立且可清理的持久化存储/源，复现桌面端的 localStorage、IndexedDB 隔离行为，
  并用原生下载、文件选择、网络权限与通知能力补足 Web 限制；
- 原生网络权限可以在宿主层强化“无网络工具”的隔离，解决网页 CSP 无法禁止页面导航的缺口。
- 移动端原生网络栈同样不受浏览器 CORS 限制，可直接从 Releases 下载资产，不需要复刻桌面 IPC。

更详细的分层和演进建议见 [`docs/architecture.md`](docs/architecture.md)。

## 已知限制

- 工具资源下载目前面向**公开仓库**；私有仓库的资产下载需要额外的认证代理。
- 浏览器预览模式不能直接安装 Release 工具（GitHub 不提供跨域下载头）；完整安装/更新请使用桌面版。
- 浏览器预览模式没有工具的本地存储与动态资源能力；这些能力需要桌面版的原生工具源。
- 桌面版工具源是自定义 `app://` 源：不支持 cookie 持久化和 Service Worker；localStorage / sessionStorage /
  IndexedDB 已支持。
- 没有工具签名/发布者身份验证；发布仓库和本地导入文件都应来自可信来源。
- 删除本机工具不会删除 GitHub Release；重新同步后可再次安装。
- 清除应用的站点数据会同时清除已安装工具、设置和目录缓存。
- 桌面端目前提供 `pnpm desktop` 与便携目录打包，不含带签名的安装器；macOS 打包脚本尚未提供。
- 仓库顶层尚未指定项目许可证；`templates/` 中示例 manifest 的 `MIT` 仅作示例。
