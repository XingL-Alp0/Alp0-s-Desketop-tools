import { useEffect, useMemo, useState, type FormEvent } from "react";
import {
  DEFAULT_TOOL_REPOSITORY,
  TOOLBOX_VERSION,
  normalizeRepository,
} from "@alp0/tool-core";
import {
  CircleAlert,
  CloudDownload,
  ExternalLink,
  Eye,
  EyeOff,
  HardDriveDownload,
  Info,
  RefreshCw,
  RefreshCcw,
  ShieldCheck,
  Trash2,
} from "lucide-react";
import type { AppConfig } from "../lib/config";
import { formatRelativeTime } from "../lib/format";
import { isDesktopRuntime } from "../lib/platform";
import { ConfirmDialog } from "../components/ConfirmDialog";
import { GitHubMark } from "../components/GitHubMark";
import { Spinner } from "../components/Spinner";

export interface SettingsCatalogSummary {
  releases: number;
  fetchedAt: string | null;
  loading: boolean;
  error: string | null;
  skipped: number;
}

interface SettingsPageProps {
  config: AppConfig;
  installedCount: number;
  catalogSummary: SettingsCatalogSummary;
  onSaveConfig: (config: AppConfig) => void;
  onSync: () => void;
  onClearCache: () => Promise<void>;
  onClearInstalled: () => Promise<void>;
}

export function SettingsPage({
  config,
  installedCount,
  catalogSummary,
  onSaveConfig,
  onSync,
  onClearCache,
  onClearInstalled,
}: SettingsPageProps) {
  const [repositoryInput, setRepositoryInput] = useState(config.repository);
  const [tokenInput, setTokenInput] = useState(config.token);
  const [showToken, setShowToken] = useState(false);
  const [repositoryError, setRepositoryError] = useState<string | null>(null);
  const [clearingCache, setClearingCache] = useState(false);
  const [confirmClearInstalled, setConfirmClearInstalled] = useState(false);
  const [clearingInstalled, setClearingInstalled] = useState(false);

  useEffect(() => {
    setRepositoryInput(config.repository);
    setTokenInput(config.token);
    setRepositoryError(null);
  }, [config.repository, config.token]);

  const normalizedPreview = useMemo(
    () => normalizeRepository(repositoryInput),
    [repositoryInput],
  );

  function handleSave(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const normalized = normalizeRepository(repositoryInput);
    if (!normalized) {
      setRepositoryError("请输入 owner/repo 或 GitHub 仓库地址，例如 owner/repo。");
      return;
    }
    setRepositoryError(null);
    const next = { repository: normalized, token: tokenInput.trim() };
    onSaveConfig(next);
    setRepositoryInput(normalized);
    setTokenInput(next.token);
  }

  async function handleClearCache() {
    if (clearingCache || catalogSummary.loading) {
      return;
    }
    setClearingCache(true);
    try {
      await onClearCache();
    } finally {
      setClearingCache(false);
    }
  }

  async function handleConfirmClearInstalled() {
    setClearingInstalled(true);
    try {
      await onClearInstalled();
      setConfirmClearInstalled(false);
    } finally {
      setClearingInstalled(false);
    }
  }

  const cacheStatus = catalogSummary.loading
    ? "正在同步…"
    : catalogSummary.error
      ? "同步失败"
      : catalogSummary.fetchedAt
        ? "已缓存"
        : "尚未同步";

  return (
    <div className="page-stack settings-page">
      <section className="panel settings-source">
        <div className="panel-heading">
          <span className="panel-icon panel-icon--dark" aria-hidden="true">
            <GitHubMark size={20} />
          </span>
          <div>
            <h2>工具来源</h2>
            <p>工具箱只从该 GitHub 仓库的 Releases 发现和下载工具；默认不内置任何工具。</p>
          </div>
        </div>

        <form className="settings-form" onSubmit={handleSave} noValidate>
          <div className="field">
            <label htmlFor="settings-repository">GitHub 仓库</label>
            <input
              id="settings-repository"
              value={repositoryInput}
              onChange={(event) => {
                setRepositoryInput(event.target.value);
                if (repositoryError) {
                  setRepositoryError(null);
                }
              }}
              placeholder={DEFAULT_TOOL_REPOSITORY}
              aria-invalid={Boolean(repositoryError)}
              aria-describedby={
                repositoryError ? "settings-repository-error" : "settings-repository-hint"
              }
              autoComplete="off"
              spellCheck={false}
            />
            {repositoryError ? (
              <p id="settings-repository-error" className="field-error" role="alert">
                {repositoryError}
              </p>
            ) : (
              <p id="settings-repository-hint" className="field-hint">
                支持 owner/repo、https://github.com/owner/repo 或 git@github.com:owner/repo.git。
              </p>
            )}
            {normalizedPreview ? (
              <a
                className="text-link settings-repo-link"
                href={`https://github.com/${normalizedPreview}`}
                target="_blank"
                rel="noreferrer"
              >
                <GitHubMark size={14} />
                github.com/{normalizedPreview}
                <ExternalLink size={12} />
              </a>
            ) : null}
          </div>

          <div className="field">
            <label htmlFor="settings-token">GitHub Token（可选）</label>
            <div className="input-with-action">
              <input
                id="settings-token"
                type={showToken ? "text" : "password"}
                value={tokenInput}
                onChange={(event) => setTokenInput(event.target.value)}
                placeholder="ghp_… 或 github_pat_…"
                aria-describedby="settings-token-hint"
                autoComplete="off"
                spellCheck={false}
              />
              <button
                type="button"
                className="icon-button input-action"
                onClick={() => setShowToken((value) => !value)}
                aria-label={showToken ? "隐藏 Token" : "显示 Token"}
                title={showToken ? "隐藏 Token" : "显示 Token"}
              >
                {showToken ? <EyeOff size={17} /> : <Eye size={17} />}
              </button>
            </div>
            <p id="settings-token-hint" className="field-hint">
              公开仓库只读访问无需 Token。填写后仅保存在此浏览器，并只发送给{" "}
              <code>api.github.com</code>，用于提高 API 速率限制。
            </p>
          </div>

          <div className="settings-form-footer">
            <p className="settings-safe-note">
              <ShieldCheck size={16} aria-hidden="true" />
              不要在此填写用于发布的写权限 Token；发布工具请使用本地命令行或 GitHub Actions。
            </p>
            <button type="submit" className="btn btn-primary">
              保存设置
            </button>
          </div>
        </form>
      </section>

      <div className="settings-columns">
        <section className="panel">
          <div className="panel-heading">
            <span className="panel-icon" aria-hidden="true">
              <CloudDownload size={20} />
            </span>
            <div>
              <h2>同步与缓存</h2>
              <p>目录读取自 GitHub Releases，缓存仅存于本机。</p>
            </div>
          </div>

          <dl className="settings-rows">
            <div>
              <dt>目录状态</dt>
              <dd>{cacheStatus}</dd>
            </div>
            <div>
              <dt>可发现工具</dt>
              <dd>{catalogSummary.releases} 个</dd>
            </div>
            <div>
              <dt>上次同步</dt>
              <dd>{formatRelativeTime(catalogSummary.fetchedAt)}</dd>
            </div>
            <div>
              <dt>已忽略的 Release</dt>
              <dd>{catalogSummary.skipped} 个</dd>
            </div>
          </dl>

          {catalogSummary.error ? (
            <div className="notice notice--error" role="status">
              <CircleAlert size={18} aria-hidden="true" />
              <p>{catalogSummary.error}</p>
            </div>
          ) : null}

          <div className="panel-actions">
            <button
              type="button"
              className="btn btn-secondary"
              onClick={onSync}
              disabled={catalogSummary.loading || clearingCache}
            >
              {catalogSummary.loading ? <Spinner size={16} /> : <RefreshCw size={16} />}
              立即同步
            </button>
            <button
              type="button"
              className="btn btn-ghost"
              onClick={() => void handleClearCache()}
              disabled={clearingCache || catalogSummary.loading}
            >
              {clearingCache ? <Spinner size={16} /> : <RefreshCcw size={16} />}
              清除缓存并重新同步
            </button>
          </div>
        </section>

        <section className="panel">
          <div className="panel-heading">
            <span className="panel-icon" aria-hidden="true">
              <HardDriveDownload size={20} />
            </span>
            <div>
              <h2>本地数据</h2>
              <p>已安装工具保存在 IndexedDB；桌面版工具另有自己的独立存储。</p>
            </div>
          </div>

          <div className="settings-stat">
            <strong>{installedCount}</strong>
            <span>个工具安装在本机</span>
          </div>
          <p className="settings-copy">
            移除或清空工具会删除其文件、运行时镜像与工具自己的本地存储。清理应用站点数据会同时移除这些工具，
            但不会影响 GitHub Release，也不会删除你最初导入的文件。
          </p>
          <div className="panel-actions">
            <button
              type="button"
              className="btn btn-danger"
              onClick={() => setConfirmClearInstalled(true)}
              disabled={installedCount === 0}
            >
              <Trash2 size={16} />
              清空已安装工具
            </button>
          </div>
        </section>
      </div>

      <section className="panel">
        <div className="panel-heading">
          <span className="panel-icon" aria-hidden="true">
            <Info size={20} />
          </span>
          <div>
            <h2>关于工具箱</h2>
            <p>工具规范与核心逻辑独立于界面，为后续 Android / HarmonyOS 外壳保留复用空间。</p>
          </div>
        </div>

        <div className="about-grid">
          <div className="about-fact">
            <span>工具箱版本</span>
            <strong>v{TOOLBOX_VERSION}</strong>
          </div>
          <div className="about-fact">
            <span>工具规范</span>
            <strong>v1</strong>
          </div>
          <div className="about-fact">
            <span>界面</span>
            <strong>React 19 + TypeScript</strong>
          </div>
          <div className="about-fact">
            <span>本地运行时</span>
            <strong>
              {isDesktopRuntime() ? "独立工具源 + 隔离 iframe" : "Blob 文档 + 隔离 iframe"}
            </strong>
          </div>
        </div>

        <p className="settings-copy">
          工具以 ZIP 或单文件 HTML 分发，在隔离沙箱中运行。核心包（<code>@alp0/tool-core</code>
          ）负责元数据、版本、打包与 Release 协议，不依赖浏览器 DOM，后续可供移动端外壳或桌面容器复用。
          桌面版通过 Electron 主进程下载 Release 资产，并为每个工具提供独立源以支持原生模块、动态资源与隔离存储。
        </p>

        <div className="settings-links">
          <a
            className="text-link"
            href={`https://github.com/${config.repository}`}
            target="_blank"
            rel="noreferrer"
          >
            <GitHubMark size={14} />
            发布仓库
            <ExternalLink size={12} />
          </a>
          <a
            className="text-link"
            href={`https://github.com/${config.repository}/blob/main/docs/tool-spec.md`}
            target="_blank"
            rel="noreferrer"
          >
            工具规范
            <ExternalLink size={12} />
          </a>
          <a
            className="text-link"
            href={`https://github.com/${config.repository}/blob/main/docs/publishing.md`}
            target="_blank"
            rel="noreferrer"
          >
            发布指南
            <ExternalLink size={12} />
          </a>
          <a
            className="text-link"
            href={`https://github.com/${config.repository}/blob/main/docs/architecture.md`}
            target="_blank"
            rel="noreferrer"
          >
            架构说明
            <ExternalLink size={12} />
          </a>
        </div>
      </section>

    <ConfirmDialog
      open={confirmClearInstalled}
      title="清空全部已安装工具？"
      description={`将从此设备删除 ${installedCount} 个工具、其文件与本地存储，不会删除 GitHub Release 或你最初导入的源文件。`}
        confirmLabel="清空工具"
        busy={clearingInstalled}
        onCancel={() => setConfirmClearInstalled(false)}
        onConfirm={() => void handleConfirmClearInstalled()}
      />
    </div>
  );
}
