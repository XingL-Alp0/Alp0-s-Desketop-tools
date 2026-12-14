# 发布工具

工具通过这个仓库的 **GitHub Releases** 分发。本指南覆盖从工具源到可安装 Release 的完整流程。

## 1. 准备

- Node.js ≥ 22.12，pnpm（仓库声明为 `pnpm@12.4.2`）；
- 一个可以写入本仓库 `Contents` 的 GitHub Token（本地发布时），或直接使用 GitHub Actions 自带的 `GITHUB_TOKEN`；
- 仓库的默认分支为 `main`。

先安装依赖：

```powershell
pnpm install
```

## 2. 创建工具源

把模板复制到 `tools/<id>/`：

```powershell
Copy-Item -Recurse templates/zip-tool tools/my-tool
# 或
Copy-Item -Recurse templates/html-tool tools/my-html-tool
```

要求：

- 目录名必须与 `tool.json` 中的 `id` 一致；
- 同一 `id` 必须保持稳定；修改 `id` 会被工具箱视为另一个工具；
- 每次发布使用新的 `version`（SemVer）。

编辑 `tool.json`，参照 [工具规范](./tool-spec.md) 填写分类、标签、简介、作者、许可证、入口与权限。
如果工具使用 ES module、动态资源和 localStorage / IndexedDB，请在桌面版验证；这些能力不属于浏览器预览的降级运行时。

## 3. 本地校验和试运行

```powershell
pnpm validate:tools
```

这会校验每个工具并在内存中构建，确认 manifest、入口、路径和产物都符合规范。

```powershell
pnpm build:tools
```

构建产物位于 `dist/tools/`：

```text
dist/tools/my-tool-1.0.0.zip
dist/tools/my-tool-1.0.0.tool.json
```

可以直接在本地工具箱的「导入工具」中导入构建产物，确认运行效果，或者把源目录构建产物发布后再在
「发现工具」中同步安装。

## 4. 提交源文件

Release 标签应指向包含该版本源文件的提交。请先提交并推送：

```powershell
git add tools/my-tool
git commit -m "feat(tool): add my-tool 1.0.0"
git push
```

本地发布脚本若不指定 `--target`，GitHub 会把标签放在默认分支当前提交上。为了确保标签指向正确内容，
在本地发布前先推送提交，或显式使用 `--target main`。

## 5. 发布

### 方式 A：GitHub Actions（推荐）

在仓库页面依次点击 **Actions → Publish tool → Run workflow**：

- `tool`：`tools/` 下的目录名，即工具 `id`；
- `prerelease`：是否标记为预发布。

工作流会安装依赖、运行测试，然后调用发布脚本。它使用仓库自带的 `GITHUB_TOKEN`
（`permissions: contents: write`），不需要额外配置 Secret。

工作流文件：[`.github/workflows/publish-tool.yml`](../.github/workflows/publish-tool.yml)。

### 方式 B：本地命令行

1. 创建 Token：
   - Classic Token：勾选 `repo`（公开仓库也可以只勾选 `public_repo`）；
   - 或 Fine-grained Token：对目标仓库授予 `Contents: Read and write`。
2. 设置环境变量（PowerShell 示例）：

   ```powershell
   $env:GITHUB_TOKEN = "github_pat_..."
   ```

3. 先做一次不会访问 GitHub 的 dry-run：

   ```powershell
   pnpm publish:tool -- --tool my-tool --dry-run
   ```

4. 正式发布：

   ```powershell
   pnpm publish:tool -- --tool my-tool
   ```

可用参数：

| 参数 | 说明 |
| --- | --- |
| `--tool <id>` | 必填，工具目录名。 |
| `--repo <owner/repo>` | 覆盖发布仓库；默认 `XingL-Alp0/Alp0-s-Desketop-tools`。 |
| `--token <token>` | 直接传 Token；优先推荐 `GITHUB_TOKEN` 环境变量，避免出现在进程列表/历史中。 |
| `--prerelease` | 标记为预发布。版本号带预发布后缀时会自动标记。 |
| `--target <ref>` | 指定 tag 指向的分支或提交。Actions 中自动使用 `GITHUB_SHA`。 |
| `--dry-run` | 只校验、打印计划，不访问 GitHub。 |

脚本会：

1. 校验并构建指定工具；
2. 检查规范标签是否已存在；
3. 创建 Release（tag + 标题 + 说明 + 隐藏 manifest 标记）；
4. 上传 `<id>-<version>.tool.json` 和 `<id>-<version>.zip|html`。

如果 Release 已创建但资源上传失败，脚本会中止并打印 Release 地址；请在该 Release 手动补传资源，
或删除后提升版本号重新发布。

## 6. 发布后验证

1. 打开桌面版工具箱（`pnpm desktop`）→「发现工具」→ 点击「同步」；
2. 找到新工具并安装；
3. 点「打开」确认运行正常；
4. 如果修改了工具，提升版本号并重复上述流程，工具箱会出现「可更新至 vX」。

## 7. 标签约定

发布标签的路径包含分类：

```text
tool/<category>/<id>@v<version>
```

例如：

```text
tool/developer/json-formatter@v1.2.0
```

Release 标题以 `[分类展示名]` 开头，manifest 的 `category` 必须与之一致。检索用的 `tags` 写在 manifest 中。
GitHub Releases 没有独立的 label 字段，所以分类标签体现在 Git tag、标题和 manifest 中。

## 8. 注意事项

- **不要复用版本号**。GitHub Release 的标签与资源一旦发布，应保持不可变。修改工具请提升 `version`。
- 不要把写权限 Token 填进工具箱的「设置」页；该处 Token 只用于读取公开目录和提高 API 速率限制。
- 当前工具箱只支持公开仓库的 Release 资源下载。
- 浏览器预览模式不能直接下载 Release 资产（GitHub 不提供跨域下载头）；请在桌面版中安装/更新。
- 发布仓库为空时，「发现工具」会处于空状态；发布第一个 Release 后即可同步到。
- 若仓库启用了分支保护或标签保护，请确保 Actions/发布 Token 具备创建 tag 和 Release 的权限。
- `pnpm publish:tool` 只发布指定版本，不会修改提交历史。
