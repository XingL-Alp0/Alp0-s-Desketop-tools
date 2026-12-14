# 工具规范 v1

本文档定义 Alp0 工具箱如何识别、校验、打包与运行工具。机器可读的 JSON Schema 位于
[`packages/tool-core/schema/tool.schema.json`](../packages/tool-core/schema/tool.schema.json)，
由 `pnpm schema:generate` 从运行时使用的 Zod schema 生成。

> Release 工具的下载安装发生在桌面版（`pnpm desktop`）中；浏览器预览模式只能浏览目录、导入本地 ZIP/HTML
> 和运行工具。规范本身不依赖下载通道。

## 1. 工具包格式

工具箱支持两种分发格式，清单字段 `format` 必须与文件一致。

### 1.1 单文件 HTML（`format: "html"`）

- 一个自包含的 `.html` 文件，入口由 `entry` 指定（通常为 `index.html`）。
- 元数据以 JSON 形式嵌入 `<head>`：

```html
<script type="application/json" id="alp0-tool-manifest">
{ "schemaVersion": 1, "id": "hello-html", "...": "..." }
</script>
```

- 源目录只能包含 `tool.json` 和这个入口 HTML；构建脚本会拒绝其他文件，避免作者误以为额外资源会被打进 HTML。
- 需要远程 CDN、接口或远程图片时，必须声明 `permissions: ["network"]`。
- 本地样式、脚本、图片应写在文件内（或使用 data URL）。

### 1.2 ZIP 工具包（`format: "zip"`）

- 包根目录必须有 `tool.json`，入口 HTML 由 `entry` 指定。
- 其余文件按相对路径引用。导入器容忍多余的单一顶层目录（例如整个文件夹被压缩），会自动展开并给出提示。
- 运行时会把本地 CSS、JS、图片、字体等内联进自包含文档，使 `link[rel=stylesheet]`、`script[src]`、`img[src]`、
  `img[srcset]`、CSS `url()` / `@import` 等常见用法无需网络即可工作。
Bridge 会接管相对路径的 `fetch`（仅 GET/HEAD），因此 `fetch("./data.json")` 这类用法也可以工作。
- 建议使用相对路径（`./assets/...` 或 `assets/...`）；根路径 `/assets/...` 也会被解析为包内路径。

### 1.3 体积与路径限制

| 项目 | 限制 |
| --- | --- |
| ZIP 文件大小 | 64 MiB |
| 单文件 HTML 大小 | 32 MiB |
| ZIP 解压后总大小 | 192 MiB |
| ZIP 文件数 | 3000 |

路径规则：

- 使用 UTF-8，分隔符为 `/`，最大 240 个字符；
- 不能是绝对路径，不能包含 `..`、`.`、空段、反斜杠、冒号、`?`、`#` 或控制字符；
- 入口文件必须以**小写** `.html` 结尾。

不满足路径规则的 ZIP 会被整体拒绝（包括路径穿越尝试）。

## 2. 元数据（`tool.json`）

未知字段会被拒绝，以保证工具箱、发布脚本和未来移动端对同一份契约保持一致。

```json
{
  "schemaVersion": 1,
  "id": "json-formatter",
  "name": "JSON 格式化",
  "version": "1.2.0",
  "format": "zip",
  "category": "developer",
  "tags": ["json", "formatter", "开发"],
  "summary": "格式化、压缩并校验 JSON。",
  "description": "可选的纯文本详细说明，保留换行。",
  "author": "Alp0",
  "license": "MIT",
  "entry": "index.html",
  "minToolboxVersion": "0.1.0",
  "permissions": []
}
```

| 字段 | 必填 | 说明 |
| --- | --- | --- |
| `schemaVersion` | 是 | 必须是数字 `1`。规范不兼容升级时会提高该值。 |
| `id` | 是 | 全局唯一，小写 kebab-case（`^[a-z0-9]+(?:-[a-z0-9]+)*$`），2–48 个字符。发布后不要修改；它同时是安装键和源目录名。 |
| `name` | 是 | 展示名称，1–40 个字符。 |
| `version` | 是 | SemVer 2.0.0，例如 `1.0.0`、`1.2.0-beta.1`。 |
| `format` | 是 | `"html"` 或 `"zip"`。 |
| `category` | 是 | 分类 ID，必须来自下方分类表，数量恰好一个。 |
| `tags` | 是 | 1–8 个检索标签，每个 1–24 个字符。只允许小写字母、数字、中文（以及其它小写/无大小写文字）和单个连字符。 |
| `summary` | 是 | 卡片简介，1–100 个字符。 |
| `description` | 否 | 纯文本详细说明，最长 4000 个字符；换行会保留。 |
| `author` | 是 | 作者/维护者，1–60 个字符。 |
| `license` | 是 | 许可证标识，1–40 个字符。推荐 SPDX 标识；本地导入时默认 `UNLICENSED`。 |
| `entry` | 是 | 入口 HTML 的相对路径，必须以 `.html` 结尾。 |
| `minToolboxVersion` | 否 | 最低工具箱版本，默认 `0.1.0`。当前工具箱不满足时不允许安装/导入。 |
| `permissions` | 否 | 额外能力列表，默认 `[]`，见权限表。 |

## 3. 分类

分类 ID 是稳定的 API 值，不应翻译或改名。新分类需要同时更新核心包、JSON Schema、文档和发布标签约定。

| ID | 展示名 | 说明 |
| --- | --- | --- |
| `developer` | 开发工具 | 调试、格式化、编码、生成器等。 |
| `text` | 文本处理 | 文本转换、写作辅助、排版与内容整理。 |
| `media` | 图像媒体 | 图片、音频、视频与图形素材。 |
| `productivity` | 效率办公 | 笔记、清单、时间管理与办公流程。 |
| `utility` | 系统实用 | 计算、系统信息、文件处理等日常帮助。 |
| `security` | 安全隐私 | 加密、脱敏、密码与隐私保护。 |
| `education` | 教育学习 | 学习辅助、知识整理、交互演示。 |
| `lifestyle` | 生活娱乐 | 生活记录、趣味互动、轻量休闲。 |
| `other` | 其他 | 暂时无法归入以上分类。 |

## 4. 标签与发布标签

工具有两层“标签”：

1. **检索标签** `tags`：写在 manifest 中，用于工具箱搜索、展示和分类之外的细分。
2. **发布标签（Git tag）**：每个工具版本使用唯一的 Git 标签：

```text
tool/<category>/<id>@v<version>
```

例如：

```text
tool/developer/json-formatter@v1.2.0
```

分类编码在发布标签的路径中，Release 标题以 `[分类展示名]` 开头，manifest 中的 `category` 必须与标签一致。
这使“按分类使用不同发布标签”的同时，工具箱也能从 Release 列表直接恢复分类。

GitHub Releases API 没有与 Issues 相同的 `labels` 字段，因此分类标签落在 Release 的 Git tag、Release 标题和
manifest 中；`tags` 字段则提供工具级的检索标签。

## 5. 权限

| 权限 | 运行时行为 |
| --- | --- |
| `network` | 允许工具发起外部网络请求、加载远程资源。未声明时，桌面版通过响应头 CSP、浏览器预览通过 `<head>` CSP 禁止外部连接和远程脚本/样式/图片/字体/媒体。 |
| `downloads` | 给 iframe 增加 `allow-downloads`，允许工具触发文件下载。 |
| `clipboard-read` | 给 iframe 增加 clipboard-read 权限策略，允许在浏览器许可下读取剪贴板。 |
| `clipboard-write` | 给 iframe 增加 clipboard-write 权限策略，允许在浏览器许可下写入剪贴板。 |

权限是工具对用户的能力声明，不是操作系统级沙箱：

- 未声明 `network` 时，CSP 会阻止 `fetch` / XHR / WebSocket / EventSource 等外部网络 API 以及远程资源加载。
  桌面版允许工具从自身源读取包内文件（包括 `fetch`、XHR、动态加载）；浏览器预览通过本地 bridge 提供包内
  文件的相对 `fetch`。两者都不经过外部网络。
- CSP 不能可移植地禁止页面导航本身。工具可以把自身 iframe 导航到外部 URL（其中可能携带数据）。
  因此仍应只运行可信来源的工具；导入本地工具前请自行确认其代码。
- 工具始终运行在 `sandbox` iframe 中，没有 `allow-popups` 或顶层导航权限。
  - **桌面版**的 iframe 带 `allow-same-origin`，但工具位于独立源 `app://tool-<id>.alp0tool`，与工具箱的
    `app://bundle` 跨源。工具可以访问自己的源、自己的 localStorage/sessionStorage/IndexedDB，不能访问工具箱或
    其他工具的 IndexedDB、`localStorage`、DOM 或父窗口。
  - **浏览器预览**的 iframe 没有 `allow-same-origin`，文档源为 opaque origin，因此不能访问工具箱的数据，
    也没有自己的持久化存储。
- 浏览器预览运行时会移除工具自带的 CSP / `<base>` / 无网络时的 meta refresh；桌面版直接提供原始文件，
  保留工具自身的 CSP / `<base>`，在未声明 `network` 时额外叠加主进程下发的响应头 CSP。

## 6. 运行时模型与限制

### 6.1 桌面版（完整能力）

桌面版为每个工具提供独立源，并直接提供包内原始文件，因此工具按标准 Web 方式编写即可：

- 相对路径按工具源 `app://tool-<id>.alp0tool` 解析，入口 HTML 保持原样；CSS/JS/图片/字体/媒体可以使用相对路径或
  以工具源为根的路径。
- 支持 ES module、相对路径的静态/动态 import、`import.meta.url`、import maps；bare import 请使用 import map
  或预先打包。
- 支持 `fetch`、`XMLHttpRequest`、动态创建 `<script>` / `<link>` / `<img>`、Web Worker、包内 iframe 子页面。
- 支持 `localStorage`、`sessionStorage`、`IndexedDB`，数据按工具源隔离并持久化。工具更新保留数据；
  移除工具或清空工具时会清理该工具的文件镜像与源存储。
- 不支持 `app://` 自定义源的 cookie 持久化；Service Worker 暂未启用（避免工具更新后被旧 Service Worker
  提供缓存内容）。需要持久化的场景请使用 localStorage / IndexedDB。
- 工具仍不能读取工具箱或其他工具的数据；需要外部网络的工具必须声明 `network` 权限。

### 6.2 浏览器预览（降级）

浏览器预览（`pnpm dev` / `pnpm preview`）把工具整理成一个 opaque origin 的自包含 HTML 文档，能力受限：

- 支持静态引用的样式、脚本、图片、音频/视频、`srcset`、CSS `url()` 与 `@import`；
  相对 `fetch("./path")` 通过本地 bridge 读取包内文件（GET/HEAD）。
- 不支持相对 ES module import、动态 import、`XMLHttpRequest` 读取包内文件、动态插入的本地脚本/样式/图片、
  Web Worker、包内 iframe、Service Worker、`localStorage`、`IndexedDB`、`document.cookie` 等 API。
- 不能直接下载 Release 资产；完整能力请使用桌面版。

如果工具需要动态资源或本地存储，应按桌面版运行时编写，并在规范中记录其 `minToolboxVersion`。
同一个工具若还希望兼容浏览器预览，应把可选能力做成渐进增强，或提供不依赖这些能力的降级界面。

### 6.3 工具作者示例

桌面版不需要任何专用的存储 bridge，工具直接使用标准 Web API：

```js
// index.html: <script type="module" src="./app.js"></script>
import { format } from "./format.js";

const data = await (await fetch("./data.json")).json();
const text = format(data);

localStorage.setItem("last-result", text);
document.querySelector("#output").textContent = text;

// 较大的数据可以放进 IndexedDB；也可以动态 import("./history.js") 或创建 Worker。
```

工具不要把 `window.alp0Desktop` 当作工具 API：该对象只存在于工具箱顶层页面，工具 iframe 中不会暴露；
包内文件和存储都应通过标准的 `fetch` / XHR、DOM API 与 Web Storage / IndexedDB 使用。

## 7. Release 约定

一个 Release **只对应一个工具版本**。同一工具修改版本号后创建新 Release；不要复用或覆盖已有版本。

### 7.1 Release 标签、标题与正文

- Tag：`tool/<category>/<id>@v<version>`；
- 标题：`[分类展示名] <name> v<version>`；
- 正文：由发布脚本生成的说明文字 + 一个机器可读的隐藏标记：

```html
<!-- alp0-tool-manifest:v1:<base64(JSON(manifest))> -->
```

工具箱只读取带这个标记、标签规范、并且资源名匹配的 Release。其余 Release 会被忽略；界面会显示已忽略的数量。
标记使用 Base64 编码，避免描述文本中的 `-->` 等内容破坏解析。

### 7.2 资源名

| 资源 | 文件名 |
| --- | --- |
| 工具包 | `<id>-<version>.zip` 或 `<id>-<version>.html` |
| 元数据快照 | `<id>-<version>.tool.json` |

发布脚本总是同时上传两份资源。工具箱安装时至少需要工具包；元数据快照便于审计和第三方消费者使用。

### 7.3 预发布与最新版本

- 工具的 `version` 含预发布后缀，或 Release 被标记为 prerelease，都会视为预发布；
- 默认目录只展示每个 `id` 的最新稳定版本；
- 版本比较采用 SemVer 2.0.0 优先级，构建元数据不参与比较。

### 7.4 保留资源

- Release 创建后请保持资源不可变；修复问题请发布新的版本号；
- 已下载/安装的工具保存在本机 IndexedDB 中，删除 Release 不会自动移除本机已安装工具。

## 8. 校验与构建

```powershell
pnpm validate:tools
pnpm build:tools
pnpm schema:generate
```

- `validate:tools`：校验 `tools/` 下每个工具并构建到内存；
- `build:tools`：写出 `dist/tools/` 下的工具包和元数据快照；
- `schema:generate`：根据 `@alp0/tool-core` 的 schema 重新生成 JSON Schema。

源目录名必须与 `tool.json` 中的 `id` 完全一致。模板见 [`templates/`](../templates)。

## 9. 兼容性

- 工具箱版本 `0.1.x` 支持本规范的 `schemaVersion: 1`。
- 工具通过 `minToolboxVersion` 声明最低版本；不满足时工具箱禁用安装/导入。
- 规范变更时：
  - 向后兼容的字段/行为变更保留 `schemaVersion: 1`；
  - 破坏性变更提高 `schemaVersion` 与 `TOOL_SPEC_VERSION`，并提供迁移说明。
