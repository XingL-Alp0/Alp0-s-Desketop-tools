import { z } from "zod";
import { TOOL_CATEGORY_IDS } from "./categories";
import { HTML_ENTRY_PATTERN, MAX_TOOL_PATH_LENGTH, TOOL_PATH_PATTERN } from "./paths";
import { TOOL_PERMISSION_IDS } from "./permissions";
import { SEMVER_PATTERN } from "./semver";
import { TOOL_SPEC_VERSION, TOOLBOX_VERSION } from "./version";

export const TOOL_ID_PATTERN = "^[a-z0-9]+(?:-[a-z0-9]+)*$";
const TOOL_ID_REGEX = new RegExp(TOOL_ID_PATTERN);

export const TOOL_TAG_PATTERN = String.raw`^[\p{Ll}\p{Lo}\p{N}]+(?:-[\p{Ll}\p{Lo}\p{N}]+)*$`;
const TOOL_TAG_REGEX = new RegExp(TOOL_TAG_PATTERN, "u");

const semverRegex = new RegExp(SEMVER_PATTERN);
const entryRegex = new RegExp(HTML_ENTRY_PATTERN, "u");
const pathRegex = new RegExp(TOOL_PATH_PATTERN, "u");

export const TOOL_FORMATS = ["zip", "html"] as const;
export type ToolFormat = (typeof TOOL_FORMATS)[number];

/**
 * The canonical on-disk manifest. Unknown fields are rejected so that the spec
 * remains a reliable contract between the app, the publisher scripts and future
 * mobile clients.
 */
export const ToolManifestSchema = z.strictObject({
  schemaVersion: z.literal(TOOL_SPEC_VERSION, {
    error: `不支持的 schemaVersion，目前仅支持 ${TOOL_SPEC_VERSION}`,
  }).describe("工具元数据规范版本，目前固定为 1。"),
  id: z
    .string()
    .min(2, "工具 ID 至少需要 2 个字符")
    .max(48, "工具 ID 不能超过 48 个字符")
    .regex(TOOL_ID_REGEX, "工具 ID 只能使用小写字母、数字和单个连字符")
    .describe("全局唯一的工具 ID，小写 kebab-case，例如 json-formatter。发布后不要修改。"),
  name: z.string().min(1, "工具名称不能为空").max(40, "工具名称不能超过 40 个字符").describe("展示名称。"),
  version: z
    .string()
    .regex(semverRegex, "版本号必须符合语义化版本规范，例如 1.0.0 或 1.2.0-beta.1")
    .describe("语义化版本号（SemVer 2.0.0）。"),
  format: z.enum(TOOL_FORMATS, { error: "format 只能是 zip 或 html" }).describe("工具包格式。"),
  category: z.enum(TOOL_CATEGORY_IDS, { error: "未知的工具分类" }).describe("唯一的工具分类 ID。"),
  tags: z
    .array(
      z
        .string()
        .min(1, "标签不能为空")
        .max(24, "单个标签不能超过 24 个字符")
        .regex(TOOL_TAG_REGEX, "标签需为小写字母、数字、中文或单个连字符"),
    )
    .min(1, "至少需要一个标签")
    .max(8, "最多只能有 8 个标签")
    .describe("检索标签，小写字母/数字/中文，用连字符连接，最多 8 个。"),
  summary: z.string().min(1, "工具简介不能为空").max(100, "工具简介不能超过 100 个字符").describe("卡片上展示的一句话简介。"),
  description: z.string().max(4000, "详细说明不能超过 4000 个字符").optional().describe("可选的详细说明，纯文本并保留换行。"),
  author: z.string().min(1, "作者不能为空").max(60, "作者不能超过 60 个字符").describe("作者或维护者名称。"),
  license: z.string().min(1, "许可证不能为空").max(40, "许可证不能超过 40 个字符").describe("许可证标识，例如 MIT、Apache-2.0 或 UNLICENSED。"),
  entry: z
    .string()
    .max(MAX_TOOL_PATH_LENGTH, "入口路径过长")
    .regex(entryRegex, "入口文件必须是 .html 相对路径，不能包含 .. 或特殊协议字符")
    .describe("HTML 入口文件相对路径，必须以小写 .html 结尾，例如 index.html。"),
  minToolboxVersion: z
    .string()
    .regex(semverRegex, "最低工具箱版本必须符合 SemVer")
    .default(TOOLBOX_VERSION)
    .describe("能运行该工具的最低工具箱版本。"),
  permissions: z
    .array(z.enum(TOOL_PERMISSION_IDS, { error: "未知的工具权限" }))
    .default([])
    .describe("工具需要的可选能力。未声明 network 时，运行时默认阻止工具访问外部网络。"),
});

export type ToolManifest = z.output<typeof ToolManifestSchema>;
export type ToolManifestInput = z.input<typeof ToolManifestSchema>;

export interface ToolIssue {
  path: string;
  message: string;
}

export type ToolManifestValidation =
  | { ok: true; manifest: ToolManifest; issues: [] }
  | { ok: false; manifest: null; issues: ToolIssue[] };

export function validateToolManifest(input: unknown): ToolManifestValidation {
  const result = ToolManifestSchema.safeParse(input);
  if (result.success) {
    return { ok: true, manifest: result.data, issues: [] };
  }
  return {
    ok: false,
    manifest: null,
    issues: result.error.issues.map((issue) => ({
      path: issue.path.map(String).join("."),
      message: issue.message,
    })),
  };
}

export function formatToolIssues(issues: readonly ToolIssue[]): string {
  return issues.map((issue) => (issue.path ? `${issue.path}：${issue.message}` : issue.message)).join("；");
}

export class ToolSpecError extends Error {
  readonly issues: ToolIssue[];

  constructor(issues: ToolIssue[]) {
    super(`工具元数据不符合规范：${formatToolIssues(issues)}`);
    this.name = "ToolSpecError";
    this.issues = issues;
  }
}

export function assertToolManifest(input: unknown): ToolManifest {
  const validation = validateToolManifest(input);
  if (!validation.ok) {
    throw new ToolSpecError(validation.issues);
  }
  return validation.manifest;
}

export { pathRegex, TOOL_ID_REGEX, TOOL_TAG_REGEX };
