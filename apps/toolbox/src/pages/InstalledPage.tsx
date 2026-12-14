import { useMemo, useState } from "react";
import {
  TOOLBOX_VERSION,
  isCompatibleWithToolbox,
  type ToolRelease,
} from "@alp0/tool-core";
import { Compass, ShieldCheck, Upload } from "lucide-react";
import type { InstalledTool, ToolDetailsTarget, BusyAction } from "../types";
import {
  countCategories,
  type CategoryFilter,
} from "../lib/category-filter";
import { manifestMatchesQuery } from "../lib/search";
import { CategoryChips } from "../components/CategoryChips";
import { ConfirmDialog } from "../components/ConfirmDialog";
import { EmptyState } from "../components/EmptyState";
import { FilterEmpty } from "../components/FilterEmpty";
import { ToolCard } from "../components/ToolCard";
import { ToolGridSkeleton } from "../components/ToolGridSkeleton";

interface InstalledPageProps {
  tools: InstalledTool[];
  ready: boolean;
  error: string | null;
  catalogById: ReadonlyMap<string, ToolRelease>;
  busyTools: ReadonlyMap<string, BusyAction>;
  category: CategoryFilter;
  query: string;
  onCategoryChange: (category: CategoryFilter) => void;
  onResetFilters: () => void;
  onReloadInstalled: () => void;
  onOpenTool: (tool: InstalledTool) => void;
  onInstallRelease: (release: ToolRelease) => void;
  onRemoveTool: (tool: InstalledTool) => void;
  onImport: () => void;
  onDiscover: () => void;
  onShowDetails: (target: ToolDetailsTarget) => void;
}

export function InstalledPage({
  tools,
  ready,
  error,
  catalogById,
  busyTools,
  category,
  query,
  onCategoryChange,
  onResetFilters,
  onReloadInstalled,
  onOpenTool,
  onInstallRelease,
  onRemoveTool,
  onImport,
  onDiscover,
  onShowDetails,
}: InstalledPageProps) {
  const [pendingRemove, setPendingRemove] = useState<InstalledTool | null>(null);

  const counts = useMemo(
    () => countCategories(tools.map((tool) => tool.manifest.category)),
    [tools],
  );
  const filteredTools = useMemo(
    () =>
      tools.filter(
        (tool) =>
          (category === "all" || tool.manifest.category === category) &&
          manifestMatchesQuery(tool.manifest, query),
      ),
    [tools, category, query],
  );

  if (!ready) {
    return (
      <div className="page-stack">
        <span className="sr-only" role="status">
          正在读取本机工具…
        </span>
        <ToolGridSkeleton count={3} />
      </div>
    );
  }

  if (error) {
    return (
      <EmptyState
        artwork={false}
        compact
        eyebrow="LOCAL STORAGE"
        title="无法读取本机工具"
        description={error}
        actions={
          <button type="button" className="btn btn-primary" onClick={onReloadInstalled}>
            重试
          </button>
        }
      />
    );
  }

  if (tools.length === 0) {
    return (
      <EmptyState
        eyebrow="EMPTY BY DESIGN"
        title="工具箱还是空的"
        description="Alp0 工具箱默认不内置任何工具。去 GitHub Releases 发现工具，或把你自己的 ZIP / HTML 导入进来。"
        actions={
          <>
            <button type="button" className="btn btn-primary btn-lg" onClick={onDiscover}>
              <Compass size={17} />
              发现工具
            </button>
            <button type="button" className="btn btn-secondary btn-lg" onClick={onImport}>
              <Upload size={17} />
              导入本地文件
            </button>
          </>
        }
        note={
          <>
            <ShieldCheck size={16} aria-hidden="true" />
            <span>工具在隔离沙箱中运行，无法访问工具箱的本地数据；桌面版中每个工具拥有自己的独立存储。</span>
          </>
        }
      />
    );
  }

  return (
    <div className="page-stack">
      <div className="collection-toolbar">
        <CategoryChips value={category} counts={counts} onChange={onCategoryChange} />
        <span className="collection-meta">
          {filteredTools.length === tools.length
            ? `${tools.length} 个工具`
            : `${filteredTools.length} / ${tools.length} 个工具`}
        </span>
      </div>

      {filteredTools.length === 0 ? (
        <FilterEmpty onClear={onResetFilters} />
      ) : (
        <div className="tool-grid">
          {filteredTools.map((tool) => {
            const release = catalogById.get(tool.id) ?? null;
            const releaseCompatible = release
              ? isCompatibleWithToolbox(release.manifest.minToolboxVersion, TOOLBOX_VERSION)
              : true;
            return (
              <ToolCard
                key={tool.id}
                context="installed"
                manifest={tool.manifest}
                installed={tool}
                release={release}
                releaseCompatible={releaseCompatible}
                busyAction={busyTools.get(tool.id)}
                onOpen={() => onOpenTool(tool)}
                onInstall={release ? () => onInstallRelease(release) : undefined}
                onRemove={() => setPendingRemove(tool)}
                onShowDetails={() =>
                  onShowDetails({
                    manifest: tool.manifest,
                    installed: tool,
                    release,
                  })
                }
              />
            );
          })}
        </div>
      )}

      <ConfirmDialog
        open={pendingRemove !== null}
      title="移除工具"
      description={`将从此设备移除「${pendingRemove?.manifest.name ?? ""}」及其本地存储。工具仍保留在原始 Release 或本地文件中，可以随时重新安装或导入。`}
        confirmLabel="移除工具"
        onCancel={() => setPendingRemove(null)}
        onConfirm={() => {
          const target = pendingRemove;
          setPendingRemove(null);
          if (target) {
            onRemoveTool(target);
          }
        }}
      />
    </div>
  );
}
