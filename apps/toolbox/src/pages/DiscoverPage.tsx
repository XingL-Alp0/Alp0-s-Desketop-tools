import { useMemo } from "react";
import {
  TOOLBOX_VERSION,
  isCompatibleWithToolbox,
  type ToolRelease,
} from "@alp0/tool-core";
import {
  CircleAlert,
  ExternalLink,
  Info,
  RefreshCw,
  Upload,
} from "lucide-react";
import type { BusyAction, InstalledTool, ToolDetailsTarget } from "../types";
import type { CategoryCounts, CategoryFilter } from "../lib/category-filter";
import { formatRelativeTime } from "../lib/format";
import { isDesktopRuntime } from "../lib/platform";
import { manifestMatchesQuery } from "../lib/search";
import { CategoryChips } from "../components/CategoryChips";
import { EmptyState } from "../components/EmptyState";
import { FilterEmpty } from "../components/FilterEmpty";
import { ToolCard } from "../components/ToolCard";
import { ToolGridSkeleton } from "../components/ToolGridSkeleton";
import { GitHubMark } from "../components/GitHubMark";

interface DiscoverPageProps {
  releases: ToolRelease[];
  categoryCounts: CategoryCounts;
  fetchedAt: string | null;
  loading: boolean;
  error: string | null;
  skipped: number;
  repository: string;
  installedById: ReadonlyMap<string, InstalledTool>;
  busyTools: ReadonlyMap<string, BusyAction>;
  category: CategoryFilter;
  query: string;
  onCategoryChange: (category: CategoryFilter) => void;
  onResetFilters: () => void;
  onRefresh: () => void;
  onImport: () => void;
  onInstallRelease: (release: ToolRelease) => void;
  onOpenTool: (tool: InstalledTool) => void;
  onShowDetails: (target: ToolDetailsTarget) => void;
}

export function DiscoverPage({
  releases,
  categoryCounts,
  fetchedAt,
  loading,
  error,
  skipped,
  repository,
  installedById,
  busyTools,
  category,
  query,
  onCategoryChange,
  onResetFilters,
  onRefresh,
  onImport,
  onInstallRelease,
  onOpenTool,
  onShowDetails,
}: DiscoverPageProps) {
  const filteredReleases = useMemo(
    () =>
      releases.filter(
        (release) =>
          (category === "all" || release.manifest.category === category) &&
          manifestMatchesQuery(release.manifest, query),
      ),
    [releases, category, query],
  );
  const hasFilters = category !== "all" || query.trim().length > 0;
  const browserNotice = isDesktopRuntime() ? null : (
    <div className="notice notice--info">
      <Info size={18} aria-hidden="true" />
      <p>
        当前是浏览器预览模式。受 GitHub 跨域与浏览器沙箱限制，Release 下载、动态资源和本地存储需使用桌面版（
        <code>pnpm desktop</code>）；浏览器中仍可使用本地导入与静态降级运行。
      </p>
    </div>
  );

  if (loading && releases.length === 0) {
    return (
      <div className="page-stack">
        <span className="sr-only" role="status">
          正在同步 GitHub Releases…
        </span>
        <ToolGridSkeleton />
      </div>
    );
  }

  if (releases.length === 0) {
    if (error) {
      return (
        <div className="page-stack">
          {browserNotice}
          <EmptyState
            artwork={false}
            compact
            eyebrow="SYNC UNAVAILABLE"
            title="暂时无法读取发布仓库"
            description={error}
            actions={
              <>
                <button type="button" className="btn btn-primary" onClick={onRefresh}>
                  <RefreshCw size={16} />
                  重试同步
                </button>
                <button type="button" className="btn btn-secondary" onClick={onImport}>
                  <Upload size={16} />
                  导入本地工具
                </button>
              </>
            }
            note={
              <span>
                仓库：<code>{repository}</code>
              </span>
            }
          />
        </div>
      );
    }

    return (
      <div className="page-stack">
        {browserNotice}
        <EmptyState
          eyebrow="EMPTY RELEASES"
          title="发布仓库里还没有工具"
          description="仓库目前没有符合规范的 Release。把工具源放进 tools/ 并发布后，点击「同步」即可在这里出现。也可以先导入本地工具。"
          actions={
            <>
              <button type="button" className="btn btn-primary btn-lg" onClick={onImport}>
                <Upload size={17} />
                导入本地工具
              </button>
              <button type="button" className="btn btn-secondary btn-lg" onClick={onRefresh}>
                <RefreshCw size={17} />
                重新同步
              </button>
            </>
          }
          note={
            <>
              <span>
                上次同步：{formatRelativeTime(fetchedAt)} · 仓库：<code>{repository}</code>
              </span>
              <a
                className="text-link"
                href={`https://github.com/${repository}/blob/main/docs/publishing.md`}
                target="_blank"
                rel="noreferrer"
              >
                <GitHubMark size={14} />
                查看发布规范
                <ExternalLink size={12} />
              </a>
            </>
          }
        />
      </div>
    );
  }

  return (
    <div className="page-stack">
      {browserNotice}
      <div className="collection-toolbar">
        <CategoryChips value={category} counts={categoryCounts} onChange={onCategoryChange} />
        <span className="collection-meta">
          {hasFilters
            ? `${filteredReleases.length} / ${releases.length} 个工具`
            : `${releases.length} 个工具`}{" "}
          · 上次同步 {formatRelativeTime(fetchedAt)}
        </span>
      </div>

      {error ? (
        <div className="notice notice--error" role="status">
          <CircleAlert size={18} aria-hidden="true" />
          <p>正在显示上次同步的缓存目录。最近一次同步失败：{error}</p>
          <button type="button" className="text-button" onClick={onRefresh}>
            重试
          </button>
        </div>
      ) : null}

      {skipped > 0 ? (
        <div className="notice notice--info">
          <Info size={18} aria-hidden="true" />
          <p>已忽略 {skipped} 个不符合发布规范的 Release。</p>
        </div>
      ) : null}

      {filteredReleases.length === 0 ? (
        <FilterEmpty onClear={onResetFilters} />
      ) : (
        <div className="tool-grid">
          {filteredReleases.map((release) => {
            const installed = installedById.get(release.manifest.id) ?? null;
            const compatible = isCompatibleWithToolbox(
              release.manifest.minToolboxVersion,
              TOOLBOX_VERSION,
            );
            return (
              <ToolCard
                key={release.manifest.id}
                context="discover"
                manifest={release.manifest}
                installed={installed}
                release={release}
                releaseCompatible={compatible}
                busyAction={busyTools.get(release.manifest.id)}
                onOpen={installed ? () => onOpenTool(installed) : undefined}
                onInstall={() => onInstallRelease(release)}
                onShowDetails={() =>
                  onShowDetails({
                    manifest: release.manifest,
                    installed,
                    release,
                  })
                }
              />
            );
          })}
        </div>
      )}
    </div>
  );
}
