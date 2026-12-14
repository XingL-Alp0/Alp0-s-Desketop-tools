import { getToolCategory, getToolPermission, type ToolPermissionId } from "@alp0/tool-core";
import { CalendarDays, FileCode2, HardDriveDownload, ShieldCheck, UserRound } from "lucide-react";
import type { ToolDetailsTarget } from "../types";
import { PERMISSION_ICONS } from "../lib/permission-visuals";
import { formatBytes, formatDate, formatToolFormat } from "../lib/format";
import { CategoryIcon } from "./CategoryIcon";
import { GitHubMark } from "./GitHubMark";
import { Modal } from "./Modal";

export function ToolDetailsDialog({
  target,
  onClose,
}: {
  target: ToolDetailsTarget | null;
  onClose: () => void;
}) {
  if (!target) {
    return null;
  }
  const { manifest, installed, release } = target;
  const category = getToolCategory(manifest.category);
  const link = release?.releaseUrl || (installed?.source.type === "release" ? installed.source.releaseUrl : "");
  const sourceLabel = installed
    ? installed.source.type === "release"
      ? `GitHub Releases · ${installed.source.releaseTag}`
      : `本地导入 · ${installed.source.fileName}`
    : release
      ? `GitHub Releases · ${release.releaseTag}`
      : "本机工具";

  return (
    <Modal
      open
      onClose={onClose}
      title={manifest.name}
      description={manifest.summary}
      size="md"
    >
      <div className="detail-identity">
        <CategoryIcon category={manifest.category} size="xl" />
        <div className="detail-badges">
          <span className="badge">{category.label}</span>
          <span className="badge">v{manifest.version}</span>
          <span className="badge">{formatToolFormat(manifest.format)}</span>
          {installed ? <span className="badge badge--success">已安装</span> : null}
        </div>
      </div>

      {installed && installed.manifest.version !== manifest.version ? (
        <p className="detail-version-note">
          已安装版本：v{installed.manifest.version}
        </p>
      ) : null}

      {manifest.description ? (
        <section className="detail-section">
          <h3>详细说明</h3>
          <p className="detail-description">{manifest.description}</p>
        </section>
      ) : null}

      <section className="detail-section">
        <h3>工具信息</h3>
        <dl className="detail-grid">
          <div>
            <dt>工具 ID</dt>
            <dd className="mono">{manifest.id}</dd>
          </div>
          <div>
            <dt>作者</dt>
            <dd>
              <UserRound size={14} aria-hidden="true" />
              {manifest.author}
            </dd>
          </div>
          <div>
            <dt>许可证</dt>
            <dd>{manifest.license}</dd>
          </div>
          <div>
            <dt>最低工具箱版本</dt>
            <dd className="mono">v{manifest.minToolboxVersion}</dd>
          </div>
          <div>
            <dt>入口文件</dt>
            <dd className="mono">
              <FileCode2 size={14} aria-hidden="true" />
              {manifest.entry}
            </dd>
          </div>
          <div>
            <dt>标签</dt>
            <dd>{manifest.tags.join("、")}</dd>
          </div>
        </dl>
        <div className="detail-info-rows">
          <div>
            <CalendarDays size={15} aria-hidden="true" />
            <span>
              {installed
                ? `安装于 ${formatDate(installed.installedAt)}`
                : release
                  ? `发布于 ${formatDate(release.publishedAt)}`
                  : "尚未安装"}
            </span>
          </div>
          <div>
            {installed?.source.type === "import" ? (
              <HardDriveDownload size={15} aria-hidden="true" />
            ) : (
              <GitHubMark size={15} />
            )}
            <span>{sourceLabel}</span>
            {release && !installed ? <span>· {formatBytes(release.artifact.size)}</span> : null}
          </div>
        </div>
        {link ? (
          <a className="text-link" href={link} target="_blank" rel="noreferrer">
            在 GitHub 查看 Release
          </a>
        ) : null}
      </section>

      <section className="detail-section">
        <h3>权限</h3>
        {manifest.permissions.length === 0 ? (
          <p className="detail-muted">此工具没有声明额外权限。</p>
        ) : (
          <ul className="permission-list">
            {manifest.permissions.map((permissionId) => {
              const permission = getToolPermission(permissionId as ToolPermissionId);
              const Icon = PERMISSION_ICONS[permissionId as ToolPermissionId] ?? ShieldCheck;
              return (
                <li key={permissionId}>
                  <span className="permission-icon" aria-hidden="true">
                    <Icon size={15} />
                  </span>
                  <div>
                    <strong>{permission.label}</strong>
                    <p>{permission.description}</p>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <div className="sandbox-note">
        <ShieldCheck size={18} aria-hidden="true" />
        <p>
          工具在隔离沙箱中运行，不能读取工具箱或其他工具的本地数据。桌面版为每个工具提供独立源，支持原生模块、动态资源和
          localStorage / IndexedDB，并在移除工具时清理其存储；浏览器预览仍使用无存储的静态降级模式。
          未声明网络权限时，运行时禁止页面内的网络请求与远程资源加载。
        </p>
      </div>
    </Modal>
  );
}
