import { useEffect, useRef, useState } from "react";
import { bytesToBase64, getToolCategory } from "@alp0/tool-core";
import {
  ChevronLeft,
  CircleAlert,
  PackageOpen,
  RotateCw,
  ShieldCheck,
} from "lucide-react";
import type { InstalledTool } from "../types";
import { getInstalledToolFiles } from "../lib/db";
import { errorMessage } from "../lib/errors";
import { mimeTypeForPath } from "../lib/mime";
import {
  hasNativeToolRuntime,
  mountDesktopTool,
  nativeToolRuntimeUrl,
} from "../lib/platform";
import { runtimeAllow, runtimeSandbox } from "../lib/runtime";
import { buildRuntimeDocument } from "../lib/runtime-document";
import {
  TOOL_BRIDGE_CHANNEL,
  TOOL_BRIDGE_READ_FILE_RESULT,
  isToolBridgeReadFileRequest,
  type ToolBridgeReadFileResponse,
} from "../lib/tool-bridge";
import { CategoryIcon } from "../components/CategoryIcon";
import { Spinner } from "../components/Spinner";

interface ToolRuntimePageProps {
  tool: InstalledTool | null;
  installedReady: boolean;
  onBack: () => void;
}

type RuntimePhase = "preparing" | "ready" | "error";

export function ToolRuntimePage({
  tool,
  installedReady,
  onBack,
}: ToolRuntimePageProps) {
  const [phase, setPhase] = useState<RuntimePhase>("preparing");
  const [frameUrl, setFrameUrl] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [warnings, setWarnings] = useState<string[]>([]);
  const [frameLoaded, setFrameLoaded] = useState(false);
  const [nativeMode, setNativeMode] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const filesRef = useRef<Record<string, Uint8Array> | null>(null);

  // Serve local package files to the sandboxed tool through a postMessage bridge.
  useEffect(() => {
    const handleMessage = (event: MessageEvent) => {
      const target = iframeRef.current?.contentWindow;
      if (!target || event.source !== target || !isToolBridgeReadFileRequest(event.data)) {
        return;
      }
      const request = event.data;
      const files = filesRef.current;
      if (!files) {
        return;
      }
      const bytes = Object.prototype.hasOwnProperty.call(files, request.path)
        ? files[request.path]
        : undefined;
      const response: ToolBridgeReadFileResponse = bytes
        ? {
            channel: TOOL_BRIDGE_CHANNEL,
            type: TOOL_BRIDGE_READ_FILE_RESULT,
            requestId: request.requestId,
            ok: true,
            contentBase64: bytesToBase64(bytes),
            mimeType: mimeTypeForPath(request.path),
          }
        : {
            channel: TOOL_BRIDGE_CHANNEL,
            type: TOOL_BRIDGE_READ_FILE_RESULT,
            requestId: request.requestId,
            ok: false,
            status: 404,
            message: `未找到工具文件：${request.path}`,
          };
      target.postMessage(response, "*");
    };
    window.addEventListener("message", handleMessage);
    return () => window.removeEventListener("message", handleMessage);
  }, []);

  useEffect(() => {
    if (!tool) {
      filesRef.current = null;
      setFrameUrl("");
      return;
    }
    let cancelled = false;
    let objectUrl: string | null = null;
    setPhase("preparing");
    setError(null);
    setWarnings([]);
    setFrameUrl("");
    setFrameLoaded(false);
    setNativeMode(false);
    filesRef.current = null;

    void (async () => {
      try {
        const files = await getInstalledToolFiles(tool.id);
        if (cancelled) {
          return;
        }
        if (!files) {
          throw new Error("工具文件不存在，请重新安装该工具。");
        }
        if (hasNativeToolRuntime()) {
          await mountDesktopTool(tool.id, tool.manifest, files);
          if (cancelled) {
            return;
          }
          setNativeMode(true);
          setFrameUrl(nativeToolRuntimeUrl(tool.id, tool.manifest.entry));
          setPhase("ready");
          return;
        }

        filesRef.current = files;
        const documentResult = buildRuntimeDocument(tool.manifest, files);
        if (cancelled) {
          return;
        }
        setWarnings(documentResult.warnings);
        objectUrl = URL.createObjectURL(
          new Blob([documentResult.html], { type: "text/html;charset=utf-8" }),
        );
        setFrameUrl(objectUrl);
        setPhase("ready");
      } catch (caught) {
        if (cancelled) {
          return;
        }
        setError(errorMessage(caught));
        setPhase("error");
      }
    })();

    return () => {
      cancelled = true;
      if (objectUrl) {
        URL.revokeObjectURL(objectUrl);
      }
    };
  }, [tool?.id, tool?.manifest.entry, tool?.manifest.version, reloadKey]);

  if (!installedReady) {
    return (
      <div className="runtime-page">
        <div className="runtime-loading runtime-loading--page" role="status">
          <Spinner size={24} />
          <span>正在读取工具…</span>
        </div>
      </div>
    );
  }

  if (!tool) {
    return (
      <div className="runtime-page">
        <div className="runtime-missing">
          <span className="runtime-missing-icon" aria-hidden="true">
            <PackageOpen size={28} />
          </span>
          <h1>工具不存在或已被移除</h1>
          <p>它可能已从本机移除，或者链接中的工具 ID 不正确。</p>
          <button type="button" className="btn btn-primary" onClick={onBack}>
            <ChevronLeft size={16} />
            返回我的工具
          </button>
        </div>
      </div>
    );
  }

  const manifest = tool.manifest;
  const category = getToolCategory(manifest.category);
  const sandbox = runtimeSandbox(manifest.permissions, nativeMode);
  const allow = runtimeAllow(manifest.permissions);
  const preparing = phase === "preparing";

  return (
    <div className="runtime-page">
      <header className="runtime-bar">
        <div className="runtime-bar-left">
          <button
            type="button"
            className="icon-button icon-button--bordered"
            onClick={onBack}
            aria-label="返回我的工具"
            title="返回我的工具"
          >
            <ChevronLeft size={19} />
          </button>
          <CategoryIcon category={manifest.category} size="md" />
          <div className="runtime-heading">
            <h1>{manifest.name}</h1>
            <p>
              v{manifest.version} · {category.label}
            </p>
          </div>
        </div>
        <div className="runtime-bar-right">
          <span className="runtime-badge">
            <ShieldCheck size={14} aria-hidden="true" />
            沙箱运行
          </span>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => setReloadKey((value) => value + 1)}
            disabled={preparing}
            title="重新加载工具"
          >
            {preparing ? <Spinner size={15} /> : <RotateCw size={15} />}
            重新加载
          </button>
        </div>
      </header>

      {warnings.length > 0 ? (
        <details className="runtime-warning">
          <summary>
            <CircleAlert size={15} aria-hidden="true" />
            运行提示：部分资源可能未加载（{warnings.length}）
          </summary>
          <ul>
            {warnings.map((warning) => (
              <li key={warning}>{warning}</li>
            ))}
          </ul>
        </details>
      ) : null}

      <div className="runtime-frame">
        {phase === "error" ? (
          <div className="runtime-error" role="alert">
            <span className="runtime-error-icon" aria-hidden="true">
              <CircleAlert size={28} />
            </span>
            <h2>无法启动工具</h2>
            <p>{error}</p>
            <div className="runtime-error-actions">
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => setReloadKey((value) => value + 1)}
              >
                <RotateCw size={16} />
                重试
              </button>
              <button type="button" className="btn btn-secondary" onClick={onBack}>
                返回我的工具
              </button>
            </div>
          </div>
        ) : (
          <>
            {frameUrl ? (
              <iframe
                ref={iframeRef}
                key={`${reloadKey}:${frameUrl}`}
                className={`runtime-iframe${frameLoaded ? " is-ready" : ""}`}
                src={frameUrl}
                title={`${manifest.name} 工具`}
                sandbox={sandbox}
                allow={allow}
                referrerPolicy="no-referrer"
                onLoad={() => setFrameLoaded(true)}
              />
            ) : null}
            {!frameLoaded ? (
              <div className="runtime-loading" role="status">
                <Spinner size={24} />
                <span>正在准备工具…</span>
              </div>
            ) : null}
          </>
        )}
      </div>
    </div>
  );
}
