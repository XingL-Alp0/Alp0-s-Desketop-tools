import { useEffect, useMemo, useRef } from "react";
import { Menu, RefreshCw, Search, Upload, X } from "lucide-react";
import { Spinner } from "./Spinner";

interface TopBarProps {
  title: string;
  subtitle: string;
  searchEnabled: boolean;
  query: string;
  onQueryChange: (value: string) => void;
  onOpenSidebar: () => void;
  onSync: () => void;
  syncing: boolean;
  onImport: () => void;
}

function isMacPlatform(): boolean {
  if (typeof navigator === "undefined") {
    return false;
  }
  return /mac|iphone|ipad/i.test(navigator.platform || navigator.userAgent);
}

export function TopBar({
  title,
  subtitle,
  searchEnabled,
  query,
  onQueryChange,
  onOpenSidebar,
  onSync,
  syncing,
  onImport,
}: TopBarProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const isMac = useMemo(isMacPlatform, []);

  useEffect(() => {
    if (!searchEnabled) {
      return;
    }
    const handleKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        inputRef.current?.focus();
        inputRef.current?.select();
      }
    };
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [searchEnabled]);

  return (
    <header className="topbar">
      <div className="topbar-heading">
        <button
          type="button"
          className="icon-button topbar-menu"
          onClick={onOpenSidebar}
          aria-label="打开导航"
          title="打开导航"
        >
          <Menu size={20} />
        </button>
        <div className="topbar-title-block">
          <h1 className="page-title">{title}</h1>
          <p className="page-subtitle">{subtitle}</p>
        </div>
      </div>

      <div className="topbar-actions">
        {searchEnabled ? (
          <div className="search-field">
            <Search size={18} aria-hidden="true" />
            <input
              ref={inputRef}
              type="search"
              value={query}
              onChange={(event) => onQueryChange(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Escape") {
                  if (query) {
                    onQueryChange("");
                  } else {
                    inputRef.current?.blur();
                  }
                }
              }}
              placeholder="搜索名称、简介或标签"
              aria-label="搜索工具"
              autoComplete="off"
              spellCheck={false}
            />
            {query ? (
              <button
                type="button"
                className="search-clear"
                onClick={() => {
                  onQueryChange("");
                  inputRef.current?.focus();
                }}
                aria-label="清空搜索"
                title="清空搜索"
              >
                <X size={15} />
              </button>
            ) : (
              <kbd className="search-kbd" aria-hidden="true">
                {isMac ? "⌘ K" : "Ctrl K"}
              </kbd>
            )}
          </div>
        ) : null}

        <button
          type="button"
          className="btn btn-ghost topbar-button"
          onClick={onSync}
          disabled={syncing}
          title="同步 GitHub Releases"
          aria-label="同步 GitHub Releases"
          aria-busy={syncing}
        >
          {syncing ? <Spinner size={16} /> : <RefreshCw size={16} />}
          <span>同步</span>
        </button>
        <button
          type="button"
          className="btn btn-primary topbar-button"
          onClick={onImport}
          title="导入 ZIP 或 HTML 工具"
          aria-label="导入 ZIP 或 HTML 工具"
        >
          <Upload size={16} />
          <span>导入</span>
        </button>
      </div>
    </header>
  );
}
