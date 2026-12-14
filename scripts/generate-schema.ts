import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { getToolManifestJsonSchema } from "@alp0/tool-core";

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const outputDirectory = path.join(repoRoot, "packages", "tool-core", "schema");
const outputPath = path.join(outputDirectory, "tool.schema.json");

const schema = getToolManifestJsonSchema();
schema.$id =
  "https://raw.githubusercontent.com/XingL-Alp0/Alp0-s-Desketop-tools/main/packages/tool-core/schema/tool.schema.json";
schema.title = "Alp0 Toolbox Tool Manifest";
schema.description =
  "Alp0 Toolbox 工具元数据规范 v1。ZIP 工具放在根目录 tool.json，单文件 HTML 工具放在 <script id=\"alp0-tool-manifest\" type=\"application/json\"> 中。";

await mkdir(outputDirectory, { recursive: true });
await writeFile(outputPath, `${JSON.stringify(schema, null, 2)}\n`, "utf8");
console.log(`已生成 ${path.relative(repoRoot, outputPath)}`);
