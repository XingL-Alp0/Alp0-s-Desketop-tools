import {
  parseToolRelease,
  selectLatestReleases,
  type GitHubRelease,
  type ToolRelease,
} from "@alp0/tool-core";

export class CatalogRequestError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "CatalogRequestError";
  }
}

export interface CatalogFetchResult {
  releases: ToolRelease[];
  skipped: number;
  requestCount: number;
}

const PER_PAGE = 100;
const MAX_PAGES = 10;

async function errorDetail(response: Response): Promise<string> {
  try {
    const payload = (await response.json()) as { message?: unknown };
    return typeof payload.message === "string" ? payload.message : "";
  } catch {
    return "";
  }
}

async function describeRequestFailure(
  response: Response,
  repository: string,
): Promise<string> {
  if (response.status === 404) {
    return `找不到仓库 ${repository}，请检查仓库地址，或确认 Token 有访问权限。`;
  }
  if (response.status === 401) {
    return "GitHub Token 无效或已过期，请在「设置」中更新。";
  }
  const detail = await errorDetail(response);
  const suffix = detail ? `：${detail}` : "";
  if (response.status === 403) {
    if (response.headers.get("x-ratelimit-remaining") === "0") {
      const reset = Number(response.headers.get("x-ratelimit-reset"));
      let resetLabel = "";
      if (Number.isFinite(reset) && reset > 0) {
        resetLabel = new Intl.DateTimeFormat("zh-CN", {
          hour: "2-digit",
          minute: "2-digit",
        }).format(new Date(reset * 1000));
      }
      return `GitHub API 速率已用尽${resetLabel ? `，预计 ${resetLabel} 重置` : ""}。可以稍后重试，或在「设置」中配置只读 Token。`;
    }
    return `GitHub 拒绝了请求（403）${suffix}`;
  }
  return `GitHub API 请求失败（HTTP ${response.status}）${suffix}`;
}

/**
 * Reads every release page and keeps only releases that follow the Alp0 tool
 * release convention. Only one entry per tool id (latest stable) is returned.
 */
export async function fetchCatalog(
  repository: string,
  token: string,
): Promise<CatalogFetchResult> {
  const rawReleases: GitHubRelease[] = [];
  let requestCount = 0;
  for (let page = 1; page <= MAX_PAGES; page += 1) {
    const url = new URL(`https://api.github.com/repos/${repository}/releases`);
    url.searchParams.set("per_page", String(PER_PAGE));
    url.searchParams.set("page", String(page));
    const headers: Record<string, string> = {
      Accept: "application/vnd.github+json",
      "X-GitHub-Api-Version": "2022-11-28",
    };
    const trimmedToken = token.trim();
    if (trimmedToken) {
      headers.Authorization = `Bearer ${trimmedToken}`;
    }

    let response: Response;
    try {
      response = await fetch(url, { headers, cache: "no-store" });
      requestCount += 1;
    } catch {
      throw new CatalogRequestError("无法连接 GitHub，请检查网络连接后重试。");
    }
    if (!response.ok) {
      throw new CatalogRequestError(await describeRequestFailure(response, repository));
    }
    let payload: unknown;
    try {
      payload = (await response.json()) as unknown;
    } catch {
      throw new CatalogRequestError("GitHub 返回了无法解析的数据。");
    }
    if (!Array.isArray(payload)) {
      throw new CatalogRequestError("GitHub Releases 返回的数据格式不正确。");
    }
    rawReleases.push(...(payload as GitHubRelease[]));
    if (payload.length < PER_PAGE) {
      break;
    }
  }

  if (rawReleases.length === 0) {
    return { releases: [], skipped: 0, requestCount };
  }
  const parsed = rawReleases.map(parseToolRelease);
  const valid = parsed.filter((entry): entry is ToolRelease => entry !== null);
  return {
    releases: selectLatestReleases(valid),
    skipped: rawReleases.length - valid.length,
    requestCount,
  };
}
