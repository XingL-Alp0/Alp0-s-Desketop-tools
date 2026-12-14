import { useEffect, useMemo, useRef, useState } from "react";
import {
  TOOLBOX_VERSION,
  isCompatibleWithToolbox,
  isNewerVersion,
  type ToolRelease,
} from "@alp0/tool-core";
import { ImportDialog, type ImportToolInput } from "./components/ImportDialog";
import { Sidebar } from "./components/Sidebar";
import { Toaster } from "./components/Toaster";
import { ToolDetailsDialog } from "./components/ToolDetailsDialog";
import { TopBar } from "./components/TopBar";
import { useCatalog } from "./hooks/useCatalog";
import { useHashRoute } from "./hooks/useHashRoute";
import { useInstalled } from "./hooks/useInstalled";
import { countCategories, type CategoryFilter } from "./lib/category-filter";
import { loadConfig, saveConfig, type AppConfig } from "./lib/config";
import {
  clearInstalledTools,
  deleteInstalledTool,
  getInstalledTool,
  saveInstalledTool,
} from "./lib/db";
import { errorMessage } from "./lib/errors";
import { downloadReleaseArtifact } from "./lib/file-import";
import { deleteDesktopToolData } from "./lib/platform";
import { useToasts } from "./lib/toast";
import { DiscoverPage } from "./pages/DiscoverPage";
import { InstalledPage } from "./pages/InstalledPage";
import { SettingsPage } from "./pages/SettingsPage";
import { ToolRuntimePage } from "./pages/ToolRuntimePage";
import type {
  BusyAction,
  InstalledTool,
  ToolDetailsTarget,
} from "./types";

type MainPage = "installed" | "discover" | "settings";

const PAGE_COPY: Record<MainPage, { title: string; subtitle: (repository: string) => string }> = {
  installed: {
    title: "我的工具",
    subtitle: () => "只显示安装到本机的工具。",
  },
  discover: {
    title: "发现工具",
    subtitle: (repository) => `GitHub Releases · ${repository}`,
  },
  settings: {
    title: "设置",
    subtitle: () => "工具来源、同步缓存与本地数据。",
  },
};

export default function App() {
  const [config, setConfig] = useState<AppConfig>(loadConfig);
  const [route, navigate] = useHashRoute();
  const installed = useInstalled();
  const catalog = useCatalog(config.repository, config.token);
  const { toasts, notify, dismiss } = useToasts();

  const [query, setQuery] = useState("");
  const [installedCategory, setInstalledCategory] = useState<CategoryFilter>("all");
  const [discoverCategory, setDiscoverCategory] = useState<CategoryFilter>("all");
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [detailTarget, setDetailTarget] = useState<ToolDetailsTarget | null>(null);
  const [busyTools, setBusyTools] = useState<Map<string, BusyAction>>(() => new Map());
  const busyRef = useRef<Map<string, BusyAction>>(new Map());

  const catalogById = useMemo(
    () => new Map(catalog.releases.map((release) => [release.manifest.id, release])),
    [catalog.releases],
  );
  const installedById = useMemo(
    () => new Map(installed.tools.map((tool) => [tool.id, tool])),
    [installed.tools],
  );
  const catalogCategoryCounts = useMemo(
    () => countCategories(catalog.releases.map((release) => release.manifest.category)),
    [catalog.releases],
  );

  useEffect(() => {
    setSidebarOpen(false);
  }, [route.page, route.toolId]);

  useEffect(() => {
    if (installed.error) {
      notify("error", `无法读取本机工具：${installed.error}`);
    }
  }, [installed.error, notify]);

  function markBusy(id: string, action: BusyAction): boolean {
    if (busyRef.current.has(id)) {
      return false;
    }
    busyRef.current.set(id, action);
    setBusyTools(new Map(busyRef.current));
    return true;
  }

  function clearBusy(id: string): void {
    if (busyRef.current.delete(id)) {
      setBusyTools(new Map(busyRef.current));
    }
  }

  function handleNavigate(page: MainPage) {
    setQuery("");
    setSidebarOpen(false);
    navigate({ page, toolId: null });
  }

  function handleSelectCategory(category: CategoryFilter) {
    setQuery("");
    setDiscoverCategory(category);
    setSidebarOpen(false);
    if (route.page !== "discover") {
      navigate({ page: "discover", toolId: null });
    }
  }

  function handleOpenTool(tool: InstalledTool) {
    setDetailTarget(null);
    navigate({ page: "tool", toolId: tool.id });
  }

  function handleBackToInstalled() {
    setQuery("");
    navigate({ page: "installed", toolId: null });
  }

  function handleSaveConfig(next: AppConfig) {
    const repositoryChanged = next.repository !== config.repository;
    const persisted = saveConfig(next);
    setConfig(next);
    if (repositoryChanged) {
      setQuery("");
      setInstalledCategory("all");
      setDiscoverCategory("all");
    }
    notify(
      persisted ? "success" : "info",
      persisted
        ? "设置已保存。"
        : "设置已保存到当前会话，但浏览器禁用了本地存储。",
    );
  }

  async function handleSync() {
    const result = await catalog.refresh();
    if (result.ok) {
      notify(
        "success",
        result.count > 0
          ? `同步完成，发现 ${result.count} 个工具。`
          : "同步完成，发布仓库里还没有符合规范的工具。",
      );
    } else if (!result.cancelled) {
      notify("error", result.error);
    }
  }

  async function handleClearCache() {
    const result = await catalog.clearCache();
    if (result.ok) {
      notify(
        "success",
        result.count > 0
          ? `缓存已刷新，发现 ${result.count} 个工具。`
          : "缓存已刷新，发布仓库里还没有符合规范的工具。",
      );
    } else if (!result.cancelled) {
      notify("error", result.error);
    }
  }

  async function handleInstallRelease(release: ToolRelease) {
    const manifest = release.manifest;
    if (!isCompatibleWithToolbox(manifest.minToolboxVersion, TOOLBOX_VERSION)) {
      notify(
        "error",
        `该工具需要工具箱 v${manifest.minToolboxVersion} 或更高版本。`,
      );
      return;
    }
    if (!markBusy(manifest.id, "install")) {
      return;
    }
    try {
      const existing = await getInstalledTool(manifest.id);
      const downloaded = await downloadReleaseArtifact(release);
      const now = new Date().toISOString();
      const record: InstalledTool = {
        id: manifest.id,
        manifest: downloaded.manifest,
        source: {
          type: "release",
          repository: config.repository,
          releaseTag: release.releaseTag,
          releaseUrl: release.releaseUrl,
        },
        installedAt: existing?.installedAt ?? now,
        updatedAt: now,
      };
      await saveInstalledTool(record, downloaded.files);
      await installed.refresh();
      if (existing) {
        notify(
          "success",
          isNewerVersion(manifest.version, existing.manifest.version)
            ? `已更新「${manifest.name}」到 v${manifest.version}。`
            : `已重新安装「${manifest.name}」v${manifest.version}。`,
        );
      } else {
        notify("success", `已安装「${manifest.name}」v${manifest.version}。`);
      }
    } catch (caught) {
      notify("error", errorMessage(caught));
    } finally {
      clearBusy(manifest.id);
    }
  }

  async function handleImport(input: ImportToolInput) {
    const id = input.manifest.id;
    if (!markBusy(id, "import")) {
      throw new Error("该工具正在处理另一个操作，请稍后再试。");
    }
    try {
      const existing = await getInstalledTool(id);
      const now = new Date().toISOString();
      const record: InstalledTool = {
        id,
        manifest: input.manifest,
        source: { type: "import", fileName: input.fileName },
        installedAt: existing?.installedAt ?? now,
        updatedAt: now,
      };
      await saveInstalledTool(record, input.files);
      await installed.refresh();
      if (existing) {
        notify(
          "success",
          isNewerVersion(input.manifest.version, existing.manifest.version)
            ? `已更新「${input.manifest.name}」到 v${input.manifest.version}。`
            : `已覆盖导入「${input.manifest.name}」v${input.manifest.version}。`,
        );
      } else {
        notify(
          "success",
          `已导入「${input.manifest.name}」v${input.manifest.version}。`,
        );
      }
    } finally {
      clearBusy(id);
    }
  }

  async function handleRemoveTool(tool: InstalledTool) {
    if (!markBusy(tool.id, "remove")) {
      return;
    }
    try {
      await deleteDesktopToolData(tool.id);
      await deleteInstalledTool(tool.id);
      await installed.refresh();
      if (detailTarget?.manifest.id === tool.id) {
        setDetailTarget(null);
      }
      notify("success", `已移除「${tool.manifest.name}」及其本地数据。`);
    } catch (caught) {
      notify("error", errorMessage(caught));
    } finally {
      clearBusy(tool.id);
    }
  }

  async function handleClearInstalled() {
    try {
      for (const tool of installed.tools) {
        await deleteDesktopToolData(tool.id);
      }
      await clearInstalledTools();
      await installed.refresh();
      setDetailTarget(null);
      notify("success", "已清空本机安装的工具及其本地数据。");
    } catch (caught) {
      notify("error", errorMessage(caught));
    }
  }

  const currentTool =
    route.page === "tool" && route.toolId
      ? (installedById.get(route.toolId) ?? null)
      : null;
  const titledPage: MainPage = route.page === "tool" ? "installed" : route.page;
  const pageCopy = PAGE_COPY[titledPage];
  const searchEnabled = route.page === "installed" || route.page === "discover";

  return (
    <div className="app-shell">
      <Sidebar
        page={route.page}
        open={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
        installedCount={installed.tools.length}
        catalogCount={catalog.releases.length}
        activeCategory={route.page === "discover" ? discoverCategory : null}
        repository={config.repository}
        catalogLoading={catalog.loading}
        catalogError={catalog.error}
        fetchedAt={catalog.fetchedAt}
        onNavigate={handleNavigate}
        onSelectCategory={handleSelectCategory}
        onSync={() => void handleSync()}
      />

      {sidebarOpen ? (
        <button
          type="button"
          className="sidebar-scrim"
          onClick={() => setSidebarOpen(false)}
          aria-label="关闭导航"
        />
      ) : null}

      <main className="main-area">
        {route.page === "tool" ? (
          <ToolRuntimePage
            tool={currentTool}
            installedReady={installed.ready}
            onBack={handleBackToInstalled}
          />
        ) : (
          <>
            <TopBar
              title={pageCopy.title}
              subtitle={pageCopy.subtitle(config.repository)}
              searchEnabled={searchEnabled}
              query={query}
              onQueryChange={setQuery}
              onOpenSidebar={() => setSidebarOpen(true)}
              onSync={() => void handleSync()}
              syncing={catalog.loading}
              onImport={() => setImportOpen(true)}
            />
            <div className="page-scroll">
              {route.page === "installed" ? (
                <InstalledPage
                  tools={installed.tools}
                  ready={installed.ready}
                  error={installed.error}
                  catalogById={catalogById}
                  busyTools={busyTools}
                  category={installedCategory}
                  query={query}
                  onCategoryChange={setInstalledCategory}
                  onResetFilters={() => {
                    setQuery("");
                    setInstalledCategory("all");
                  }}
                  onReloadInstalled={() => void installed.refresh()}
                  onOpenTool={handleOpenTool}
                  onInstallRelease={(release) => void handleInstallRelease(release)}
                  onRemoveTool={(tool) => void handleRemoveTool(tool)}
                  onImport={() => setImportOpen(true)}
                  onDiscover={() => handleNavigate("discover")}
                  onShowDetails={setDetailTarget}
                />
              ) : null}
              {route.page === "discover" ? (
                <DiscoverPage
                  releases={catalog.releases}
                  categoryCounts={catalogCategoryCounts}
                  fetchedAt={catalog.fetchedAt}
                  loading={catalog.loading}
                  error={catalog.error}
                  skipped={catalog.skipped}
                  repository={config.repository}
                  installedById={installedById}
                  busyTools={busyTools}
                  category={discoverCategory}
                  query={query}
                  onCategoryChange={setDiscoverCategory}
                  onResetFilters={() => {
                    setQuery("");
                    setDiscoverCategory("all");
                  }}
                  onRefresh={() => void handleSync()}
                  onImport={() => setImportOpen(true)}
                  onInstallRelease={(release) => void handleInstallRelease(release)}
                  onOpenTool={handleOpenTool}
                  onShowDetails={setDetailTarget}
                />
              ) : null}
              {route.page === "settings" ? (
                <SettingsPage
                  config={config}
                  installedCount={installed.tools.length}
                  catalogSummary={{
                    releases: catalog.releases.length,
                    fetchedAt: catalog.fetchedAt,
                    loading: catalog.loading,
                    error: catalog.error,
                    skipped: catalog.skipped,
                  }}
                  onSaveConfig={handleSaveConfig}
                  onSync={() => void handleSync()}
                  onClearCache={handleClearCache}
                  onClearInstalled={handleClearInstalled}
                />
              ) : null}
            </div>
          </>
        )}
      </main>

      <ImportDialog
        open={importOpen}
        onClose={() => setImportOpen(false)}
        installedTools={installed.tools}
        onImport={handleImport}
      />
      <ToolDetailsDialog target={detailTarget} onClose={() => setDetailTarget(null)} />
      <Toaster toasts={toasts} onDismiss={dismiss} />
    </div>
  );
}
