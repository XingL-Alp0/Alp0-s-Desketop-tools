import {
  isNewerVersion,
  getToolCategory,
  type ToolManifest,
  type ToolRelease,
} from "@alp0/tool-core";
import {
  CircleAlert,
  CloudDownload,
  Download,
  HardDriveDownload,
  Info,
  Play,
  RefreshCw,
  Trash2,
} from "lucide-react";
import type { BusyAction, InstalledTool } from "../types";
import { formatBytes, formatToolFormat } from "../lib/format";
import { CategoryIcon } from "./CategoryIcon";
import { GitHubMark } from "./GitHubMark";
import { IconButton } from "./IconButton";
import { Spinner } from "./Spinner";

interface ToolCardProps {
  context: "installed" | "discover";
  manifest: ToolManifest;
  installed?: InstalledTool | null;
  release?: ToolRelease | null;
  releaseCompatible?: boolean;
  busyAction?: BusyAction;
  onOpen?: () => void;
  onInstall?: () => void;
  onRemove?: () => void;
  onShowDetails?: () => void;
}

export function ToolCard({
  context,
  manifest,
  installed,
  release,
  releaseCompatible = true,
  busyAction,
  onOpen,
  onInstall,
  onRemove,
  onShowDetails,
}: ToolCardProps) {
  const category = getToolCategory(manifest.category);
  const busy = busyAction !== undefined;
  const newerInCatalog = Boolean(
    installed && release && isNewerVersion(release.manifest.version, installed.manifest.version),
  );
  const updateBlocked = newerInCatalog && !releaseCompatible;
  const updateAvailable = newerInCatalog && releaseCompatible;
  const incompatibleInstall = !installed && Boolean(release) && !releaseCompatible;
  const visibleTags = manifest.tags.slice(0, 4);
  const hiddenTagCount = manifest.tags.length - visibleTags.length;

  const badges = (
    <>
      {updateBlocked ? (
        <span className="tool-badge tool-badge--warning">
          需要工具箱 v{release?.manifest.minToolboxVersion}
        </span>
      ) : updateAvailable ? (
        <span className="tool-badge tool-badge--update">可更新至 v{release?.manifest.version}</span>
      ) : null}
      {!installed && incompatibleInstall ? (
        <span className="tool-badge tool-badge--warning">
          需要工具箱 v{release?.manifest.minToolboxVersion}
        </span>
      ) : null}
      {context === "discover" && installed && !newerInCatalog ? (
        <span className="tool-badge tool-badge--installed">已安装</span>
      ) : null}
    </>
  );

  const sourceInfo = installed ? (
    installed.source.type === "release" ? (
      <>
        <GitHubMark size={13} />
        <span>GitHub</span>
      </>
    ) : (
      <>
        <HardDriveDownload size={13} />
        <span>本地导入</span>
      </>
    )
  ) : release ? (
    <>
      <CloudDownload size={13} />
      <span>{release.artifact.size > 0 ? formatBytes(release.artifact.size) : "GitHub Release"}</span>
    </>
  ) : null;

  const openButton = onOpen ? (
    <button
      type="button"
      className="btn btn-primary btn-sm"
      onClick={onOpen}
      disabled={busy}
    >
      <Play size={14} fill="currentColor" />
      打开
    </button>
  ) : null;

  const installButtonLabel =
    installed && updateAvailable ? (busyAction === "install" ? "更新中" : "更新") : busyAction === "install" ? "安装中" : "安装";

  const installButton = onInstall ? (
    <button
      type="button"
      className="btn btn-primary btn-sm"
      onClick={onInstall}
      disabled={busy}
    >
      {busyAction === "install" ? (
        <Spinner size={15} />
      ) : installed && updateAvailable ? (
        <RefreshCw size={14} />
      ) : (
        <Download size={14} />
      )}
      {installButtonLabel}
    </button>
  ) : null;

  const updateButton =
    updateAvailable && onInstall ? (
      <button
        type="button"
        className="btn btn-secondary btn-sm"
        onClick={onInstall}
        disabled={busy}
      >
        {busyAction === "install" ? <Spinner size={15} /> : <RefreshCw size={14} />}
        {busyAction === "install" ? "更新中" : "更新"}
      </button>
    ) : null;

  const removeButton = installed && onRemove ? (
    <IconButton
      label={`移除 ${manifest.name}`}
      tone="danger"
      onClick={onRemove}
      disabled={busy}
    >
      {busyAction === "remove" ? <Spinner size={16} /> : <Trash2 size={16} />}
    </IconButton>
  ) : null;

  let actions;
  if (context === "installed") {
    actions = (
      <>
        {updateButton}
        {openButton}
        {removeButton}
      </>
    );
  } else if (!installed) {
    actions = incompatibleInstall ? (
      <button
        type="button"
        className="btn btn-primary btn-sm"
        disabled
        title={`该工具需要工具箱 v${release?.manifest.minToolboxVersion} 或更高版本`}
      >
        <CircleAlert size={14} />
        需要新版工具箱
      </button>
    ) : (
      installButton
    );
  } else if (updateAvailable) {
    actions = (
      <>
        <IconButton
          label={`打开已安装的 v${installed.manifest.version}`}
          onClick={onOpen}
          disabled={busy || !onOpen}
        >
          <Play size={15} />
        </IconButton>
        {installButton}
      </>
    );
  } else {
    actions = openButton ?? installButton;
  }

  return (
    <article className={`tool-card tool-card--${context}`}>
      <header className="tool-card-head">
        <div className="tool-card-category">
          <CategoryIcon category={manifest.category} size="lg" />
          <span>{category.label}</span>
        </div>
        <div className="tool-card-head-actions">
          {badges}
          {onShowDetails ? (
            <IconButton label={`查看 ${manifest.name} 详情`} onClick={onShowDetails}>
              <Info size={17} />
            </IconButton>
          ) : null}
        </div>
      </header>

      <div className="tool-card-body">
        <h3 className="tool-card-title">{manifest.name}</h3>
        <p className="tool-card-summary">{manifest.summary}</p>
      </div>

      <div className="tool-tags" aria-label="工具标签">
        {visibleTags.map((tag) => (
          <span key={tag} className="tool-tag">
            {tag}
          </span>
        ))}
        {hiddenTagCount > 0 ? (
          <span className="tool-tag tool-tag--more" title={manifest.tags.slice(4).join("、")}>
            +{hiddenTagCount}
          </span>
        ) : null}
      </div>

      <div className="tool-card-meta">
        <span className="tool-meta-version">v{manifest.version}</span>
        <span aria-hidden="true">·</span>
        <span>{manifest.author}</span>
        <span aria-hidden="true">·</span>
        <span>{formatToolFormat(manifest.format)}</span>
      </div>

      <footer className="tool-card-footer">
        <span className="tool-source">
          {sourceInfo}
          {installed && updateAvailable ? <span className="tool-source-note">当前 v{installed.manifest.version}</span> : null}
        </span>
        <div className="tool-card-actions">{actions}</div>
      </footer>
    </article>
  );
}
