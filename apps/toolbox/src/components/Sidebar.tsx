import {
  TOOLBOX_VERSION,
  TOOL_CATEGORIES,
  type ToolCategoryId,
} from "@alp0/tool-core";
import { Compass, LibraryBig, RefreshCw, Settings2, X } from "lucide-react";
import type { RoutePage } from "../hooks/useHashRoute";
import type { CategoryFilter } from "../lib/category-filter";
import { formatRelativeTime } from "../lib/format";
import { BrandMark } from "./BrandMark";
import { CategoryAllIcon, CategoryIcon } from "./CategoryIcon";
import { GitHubMark } from "./GitHubMark";
import { Spinner } from "./Spinner";

type MainPage = "installed" | "discover" | "settings";

interface SidebarProps {
  page: RoutePage;
  open: boolean;
  onClose: () => void;
  installedCount: number;
  catalogCount: number;
  activeCategory: CategoryFilter | null;
  repository: string;
  catalogLoading: boolean;
  catalogError: string | null;
  fetchedAt: string | null;
  onNavigate: (page: MainPage) => void;
  onSelectCategory: (category: CategoryFilter) => void;
  onSync: () => void;
}

const NAV_ITEMS: Array<{ page: MainPage; label: string; icon: typeof LibraryBig }> = [
  { page: "installed", label: "我的工具", icon: LibraryBig },
  { page: "discover", label: "发现工具", icon: Compass },
  { page: "settings", label: "设置", icon: Settings2 },
];

export function Sidebar({
  page,
  open,
  onClose,
  installedCount,
  catalogCount,
  activeCategory,
  repository,
  catalogLoading,
  catalogError,
  fetchedAt,
  onNavigate,
  onSelectCategory,
  onSync,
}: SidebarProps) {
  const statusText = catalogLoading
    ? "正在同步…"
    : catalogError
      ? "同步失败，点击重试"
      : fetchedAt
        ? `已同步 · ${formatRelativeTime(fetchedAt)}`
        : "尚未同步，点击刷新";
  const statusClass = catalogLoading
    ? "is-syncing"
    : catalogError
      ? "is-error"
      : fetchedAt
        ? "is-ok"
        : "";

  const handleNavigate = (target: MainPage) => {
    onNavigate(target);
  };

  return (
    <aside
      className={`sidebar${open ? " is-open" : ""}`}
      aria-label="主导航"
    >
      <div className="sidebar-top">
        <div className="brand">
          <BrandMark size={38} />
          <div className="brand-text">
            <strong>Alp0 工具箱</strong>
            <span>TOOLBOX · v{TOOLBOX_VERSION}</span>
          </div>
        </div>
        <button
          type="button"
          className="icon-button sidebar-close"
          onClick={onClose}
          aria-label="关闭导航"
          title="关闭导航"
        >
          <X size={18} />
        </button>
      </div>

      <nav className="sidebar-nav" aria-label="页面">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active =
            page === item.page || (page === "tool" && item.page === "installed");
          const count = item.page === "installed" ? installedCount : item.page === "discover" ? catalogCount : null;
          return (
            <button
              key={item.page}
              type="button"
              className={`sidebar-nav-item${active ? " is-active" : ""}`}
              onClick={() => handleNavigate(item.page)}
              aria-current={page === item.page ? "page" : undefined}
            >
              <Icon size={18} strokeWidth={1.9} />
              <span>{item.label}</span>
              {count !== null ? <span className="sidebar-count">{count}</span> : null}
            </button>
          );
        })}
      </nav>

      <div className="sidebar-section-heading">
        <span>工具分类</span>
        <span className="sidebar-section-note">发布仓库</span>
      </div>

      <nav className="sidebar-categories" aria-label="工具分类">
        <button
          type="button"
          className={`sidebar-category${activeCategory === "all" ? " is-active" : ""}`}
          onClick={() => onSelectCategory("all")}
        >
          <CategoryAllIcon size="sm" />
          <span>全部</span>
        </button>
        {TOOL_CATEGORIES.map((category) => (
          <button
            key={category.id}
            type="button"
            className={`sidebar-category${activeCategory === category.id ? " is-active" : ""}`}
            onClick={() => onSelectCategory(category.id as ToolCategoryId)}
          >
            <CategoryIcon category={category.id} size="sm" />
            <span>{category.label}</span>
          </button>
        ))}
      </nav>

      <div className="sidebar-bottom">
        <button
          type="button"
          className="repo-card"
          onClick={onSync}
          disabled={catalogLoading}
          title="同步 GitHub Releases"
        >
          <span className="repo-card-icon">
            <GitHubMark size={18} />
          </span>
          <span className="repo-card-text">
            <span className="repo-card-name">{repository}</span>
            <span className={`repo-card-status ${statusClass}`}>
              <span className="repo-status-dot" aria-hidden="true" />
              {statusText}
            </span>
          </span>
          {catalogLoading ? <Spinner size={15} /> : <RefreshCw className="repo-refresh" size={15} />}
        </button>
        <p className="sidebar-footline">默认不内置工具 · 数据留在本机</p>
      </div>
    </aside>
  );
}
