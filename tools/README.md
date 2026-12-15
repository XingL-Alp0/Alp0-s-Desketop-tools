# tools/

这里存放要发布到 GitHub Releases 的工具源目录。**工具箱应用本身不会把这些目录打包进来**，只有发布后的 Release 才会出现在「发现工具」中。

当前工具源：

- `malody-4k-v3-acc/`：Malody 4K V3 段位 ACC 计算器；
- `checkin-reminder-stats/`：签到提醒统计；
- `tier-list-maker/`：自定义排名板，支持拖拽卡片、导入图片、手动建卡与导出图片。

每个工具一个目录，目录名必须等于 `tool.json` 中的 `id`：

```text
tools/
└── my-tool/
    ├── tool.json
    ├── index.html
    └── assets...
```

开始制作时，从 `templates/` 复制一个模板：

```powershell
Copy-Item -Recurse templates/zip-tool tools/my-zip-tool
```

然后修改 `tools/my-zip-tool/tool.json` 的 `id`、名称、简介、作者、标签与版本，并替换页面内容。

使用 ES module、动态资源或 `localStorage` / `IndexedDB` 的工具请在桌面版中试运行；
浏览器预览只提供无存储的降级运行时。

常用命令：

```powershell
pnpm validate:tools          # 校验并构建到内存，不写入文件
pnpm build:tools             # 构建到 dist/tools/
pnpm publish:tool -- --tool my-zip-tool --dry-run
```

完整规范见 [docs/tool-spec.md](../docs/tool-spec.md)，发布流程见 [docs/publishing.md](../docs/publishing.md)。
