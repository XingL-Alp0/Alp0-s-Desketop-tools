import { parseArgs } from "node:util";
import {
  DIST_TOOLS_ROOT,
  REPO_ROOT,
  ToolBuildError,
  buildSourceTool,
  listSourceToolDirectories,
  writeBuiltTool,
} from "./lib/tool-build";
import path from "node:path";

const USAGE = `用法：pnpm build:tools [--tool <id>] [--check] [--out <dir>]

  --tool <id>   只构建 tools/<id>
  --check       只校验与构建到内存，不写入文件
  --out <dir>   自定义输出目录（默认 dist/tools）
`;

async function main(): Promise<void> {
  const scriptArgs = process.argv.slice(2);
  if (scriptArgs[0] === "--") {
    scriptArgs.shift();
  }
  const { values } = parseArgs({
    args: scriptArgs,
    options: {
      tool: { type: "string" },
      check: { type: "boolean", default: false },
      out: { type: "string" },
      help: { type: "boolean", short: "h", default: false },
    },
    allowPositionals: false,
  });
  if (values.help) {
    console.log(USAGE);
    return;
  }

  const available = await listSourceToolDirectories();
  const targets = values.tool ? [values.tool] : available;
  if (targets.length === 0) {
    console.log("tools/ 中还没有工具。复制 templates/ 中的模板到 tools/<id>/ 即可开始制作。");
    return;
  }
  if (values.tool && !available.includes(values.tool)) {
    throw new ToolBuildError(
      `未找到工具目录 tools/${values.tool}。当前可用：${available.join("、") || "无"}`,
    );
  }

  const outDir = values.out ? path.resolve(values.out) : DIST_TOOLS_ROOT;
  const failures: string[] = [];
  for (const directoryName of targets) {
    try {
      const tool = await buildSourceTool(directoryName);
      if (values.check) {
        console.log(
          `✓ ${tool.manifest.id} v${tool.manifest.version}  ${tool.artifact.fileName}  (${tool.manifest.format})`,
        );
      } else {
        const written = await writeBuiltTool(tool, outDir);
        console.log(
          `✓ ${tool.manifest.id} v${tool.manifest.version} -> ${path.relative(REPO_ROOT, written.artifactPath)} + ${path.basename(written.manifestPath)}`,
        );
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      failures.push(`${directoryName}: ${message}`);
      console.error(`✗ ${directoryName}: ${message}`);
    }
  }

  if (failures.length > 0) {
    throw new ToolBuildError(`${failures.length} 个工具构建失败`);
  }
  console.log(
    values.check
      ? `校验通过：${targets.length} 个工具。`
      : `构建完成：${targets.length} 个工具，输出目录 ${path.relative(REPO_ROOT, outDir)}。`,
  );
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
});
