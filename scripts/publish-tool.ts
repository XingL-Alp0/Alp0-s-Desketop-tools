import { parseArgs } from "node:util";
import {
  DEFAULT_TOOL_REPOSITORY,
  artifactFileName,
  isSemverPrerelease,
  manifestFileName,
  normalizeRepository,
  releaseTitle,
  renderReleaseBody,
  toolReleaseTag,
  type ToolManifest,
} from "@alp0/tool-core";
import { ToolBuildError, buildSourceTool, listSourceToolDirectories, type BuiltSourceTool } from "./lib/tool-build";

const USAGE = `用法：pnpm publish:tool -- --tool <id> [--repo <owner/repo>] [--prerelease] [--target <ref>] [--dry-run]

  --tool <id>       tools/ 下的工具目录名（必填）
  --repo <repo>     owner/repo 或 GitHub 仓库 URL（默认 ${DEFAULT_TOOL_REPOSITORY}）
  --token <token>   GitHub Token；推荐改用 GITHUB_TOKEN 环境变量
  --prerelease      标记为预发布（版本号带预发布后缀时自动标记）
  --target <ref>    创建 tag 的目标分支/提交；GitHub Actions 中默认使用 GITHUB_SHA
  --dry-run         只打印发布计划，不访问 GitHub
`;

interface GitHubReleaseResponse {
  id: number;
  html_url: string;
  upload_url: string;
}

interface GitHubErrorResponse {
  message?: string;
  documentation_url?: string;
}

function githubHeaders(token: string, extra: Record<string, string> = {}): Record<string, string> {
  return {
    Accept: "application/vnd.github+json",
    Authorization: `Bearer ${token}`,
    "X-GitHub-Api-Version": "2022-11-28",
    "User-Agent": "alp0-toolbox-publisher",
    ...extra,
  };
}

async function readGitHubError(response: Response): Promise<string> {
  let detail = "";
  try {
    const payload = (await response.json()) as GitHubErrorResponse;
    detail = payload.message ?? "";
  } catch {
    try {
      detail = (await response.text()).trim();
    } catch {
      detail = "";
    }
  }
  const remaining = response.headers.get("x-ratelimit-remaining");
  if (response.status === 403 && remaining === "0") {
    return "GitHub API 速率已用尽，请稍后重试或配置 Token。";
  }
  if (response.status === 401) {
    return "GitHub Token 无效或已过期。";
  }
  if (response.status === 403) {
    return `GitHub 拒绝访问，Token 可能缺少 contents: write 权限。${detail ? `（${detail}）` : ""}`;
  }
  return `GitHub API 请求失败（HTTP ${response.status}）${detail ? `：${detail}` : ""}`;
}

async function assertReleaseDoesNotExist(
  repository: string,
  token: string,
  tag: string,
): Promise<void> {
  const response = await fetch(
    `https://api.github.com/repos/${repository}/releases/tags/${encodeURIComponent(tag)}`,
    { headers: githubHeaders(token) },
  );
  if (response.status === 404) {
    return;
  }
  if (response.ok) {
    throw new Error(`Release 标签 ${tag} 已存在，请先提升工具版本号。`);
  }
  throw new Error(await readGitHubError(response));
}

async function uploadAsset(
  uploadUrl: string,
  token: string,
  name: string,
  content: Uint8Array,
  contentType: string,
): Promise<void> {
  const url = `${uploadUrl}?name=${encodeURIComponent(name)}`;
  const response = await fetch(url, {
    method: "POST",
    headers: githubHeaders(token, {
      "Content-Type": contentType,
      "Content-Length": String(content.byteLength),
    }),
    body: content,
  });
  if (!response.ok) {
    throw new Error(`上传 ${name} 失败：${await readGitHubError(response)}`);
  }
}

function printPlan(
  repository: string,
  tool: BuiltSourceTool,
  prerelease: boolean,
  target: string | undefined,
): void {
  const manifest = tool.manifest;
  console.log(`[dry-run] 目标仓库：${repository}`);
  console.log(`  tag:       ${toolReleaseTag(manifest)}`);
  console.log(`  title:     ${releaseTitle(manifest)}`);
  console.log(`  prerelease: ${prerelease}`);
  console.log(`  target:    ${target ?? "默认分支"}`);
  console.log(`  资源：`);
  console.log(`    - ${manifestFileName(manifest)} (${tool.artifact.manifestJson.length} bytes)`);
  console.log(`    - ${artifactFileName(manifest)} (${tool.artifact.bytes.byteLength} bytes)`);
  console.log("未访问 GitHub，也没有创建任何 Release。");
}

async function main(): Promise<void> {
  const scriptArgs = process.argv.slice(2);
  if (scriptArgs[0] === "--") {
    scriptArgs.shift();
  }
  const { values } = parseArgs({
    args: scriptArgs,
    options: {
      tool: { type: "string" },
      repo: { type: "string" },
      token: { type: "string" },
      prerelease: { type: "boolean", default: false },
      target: { type: "string" },
      "dry-run": { type: "boolean", default: false },
      help: { type: "boolean", short: "h", default: false },
    },
    allowPositionals: false,
  });
  if (values.help) {
    console.log(USAGE);
    return;
  }
  if (!values.tool) {
    throw new ToolBuildError("必须通过 --tool 指定工具目录名。");
  }

  const repositoryInput = values.repo ?? process.env.GITHUB_REPOSITORY ?? DEFAULT_TOOL_REPOSITORY;
  const repository = normalizeRepository(repositoryInput);
  if (!repository) {
    throw new ToolBuildError(`无法识别的仓库地址：${repositoryInput}`);
  }

  const available = await listSourceToolDirectories();
  if (!available.includes(values.tool)) {
    throw new ToolBuildError(
      `未找到工具目录 tools/${values.tool}。当前可用：${available.join("、") || "无"}`,
    );
  }
  const tool = await buildSourceTool(values.tool);
  const manifest: ToolManifest = tool.manifest;
  const tag = toolReleaseTag(manifest);
  const prerelease = values.prerelease || isSemverPrerelease(manifest.version);
  const target = values.target ?? process.env.GITHUB_SHA;

  if (values["dry-run"]) {
    printPlan(repository, tool, prerelease, target);
    return;
  }

  const token = values.token ?? process.env.GITHUB_TOKEN;
  if (!token) {
    throw new ToolBuildError("缺少 GitHub Token：请设置 GITHUB_TOKEN 环境变量或传入 --token。");
  }

  await assertReleaseDoesNotExist(repository, token, tag);

  const releaseResponse = await fetch(`https://api.github.com/repos/${repository}/releases`, {
    method: "POST",
    headers: githubHeaders(token, { "Content-Type": "application/json" }),
    body: JSON.stringify({
      tag_name: tag,
      target_commitish: target,
      name: releaseTitle(manifest),
      body: renderReleaseBody(manifest),
      draft: false,
      prerelease,
    }),
  });
  if (!releaseResponse.ok) {
    throw new Error(await readGitHubError(releaseResponse));
  }
  const release = (await releaseResponse.json()) as GitHubReleaseResponse;
  console.log(`已创建 Release：${release.html_url}`);

  try {
    await uploadAsset(
      release.upload_url.replace(/\{\?[^}]*\}$/, ""),
      token,
      manifestFileName(manifest),
      new TextEncoder().encode(tool.artifact.manifestJson),
      "application/json",
    );
    console.log(`  ✓ ${manifestFileName(manifest)}`);
    await uploadAsset(
      release.upload_url.replace(/\{\?[^}]*\}$/, ""),
      token,
      artifactFileName(manifest),
      tool.artifact.bytes,
      "application/octet-stream",
    );
    console.log(`  ✓ ${artifactFileName(manifest)}`);
  } catch (error) {
    throw new Error(
      `${error instanceof Error ? error.message : String(error)}\nRelease 已创建但资源未传完，请到 ${release.html_url} 手动补传或删除后重试。`,
    );
  }

  console.log(`发布成功：${tag}`);
  console.log(release.html_url);
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
});
