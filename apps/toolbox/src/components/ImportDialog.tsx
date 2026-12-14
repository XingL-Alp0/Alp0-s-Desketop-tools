import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type DragEvent,
  type FormEvent,
} from "react";
import {
  TOOL_ARTIFACT_LIMITS,
  TOOL_CATEGORIES,
  TOOL_PERMISSIONS,
  type ToolCategoryId,
  type ToolManifest,
  type ToolPermissionId,
} from "@alp0/tool-core";
import {
  CheckCircle2,
  CircleAlert,
  FileArchive,
  FileCode2,
  Info,
  Upload,
} from "lucide-react";
import type { InstalledTool } from "../types";
import { errorMessage } from "../lib/errors";
import { readImportedFile, type ImportedArtifact } from "../lib/file-import";
import { formatBytes, formatToolFormat } from "../lib/format";
import {
  initialImportForm,
  validateImportForm,
  type ImportFormValues,
} from "../lib/import-form";
import { PERMISSION_ICONS } from "../lib/permission-visuals";
import { Modal } from "./Modal";
import { Spinner } from "./Spinner";

export interface ImportToolInput {
  manifest: ToolManifest;
  files: Record<string, Uint8Array>;
  fileName: string;
}

interface ImportDialogProps {
  open: boolean;
  onClose: () => void;
  installedTools: InstalledTool[];
  onImport: (input: ImportToolInput) => Promise<void>;
}

const FIELD_INPUT_IDS: Record<string, string> = {
  id: "import-id",
  name: "import-name",
  version: "import-version",
  category: "import-category",
  tags: "import-tags",
  summary: "import-summary",
  description: "import-description",
  author: "import-author",
  license: "import-license",
  entry: "import-entry",
  minToolboxVersion: "import-min-version",
  permissions: "import-permissions",
};

export function ImportDialog({
  open,
  onClose,
  installedTools,
  onImport,
}: ImportDialogProps) {
  const [artifact, setArtifact] = useState<ImportedArtifact | null>(null);
  const [form, setForm] = useState<ImportFormValues | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);
  const [parsing, setParsing] = useState(false);
  const [importing, setImporting] = useState(false);
  const [dragActive, setDragActive] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const inspection = artifact?.inspection ?? null;
  const existing = useMemo(() => {
    if (!form) {
      return null;
    }
    const id = form.id.trim().toLowerCase();
    return installedTools.find((tool) => tool.id === id) ?? null;
  }, [form, installedTools]);

  useEffect(() => {
    if (!open) {
      return;
    }
    setArtifact(null);
    setForm(null);
    setFieldErrors({});
    setFormError(null);
    setFileError(null);
    setParsing(false);
    setImporting(false);
    setDragActive(false);
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  }, [open]);

  async function handleFile(file: File) {
    if (parsing || importing) {
      return;
    }
    setFileError(null);
    setFormError(null);
    setFieldErrors({});
    setArtifact(null);
    setForm(null);
    setParsing(true);
    try {
      const imported = await readImportedFile(file);
      setArtifact(imported);
      setForm(initialImportForm(imported.inspection));
    } catch (caught) {
      setFileError(errorMessage(caught));
    } finally {
      setParsing(false);
    }
  }

  function resetToPick() {
    if (parsing || importing) {
      return;
    }
    setArtifact(null);
    setForm(null);
    setFieldErrors({});
    setFormError(null);
    setFileError(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  }

  function handleClose() {
    if (parsing || importing) {
      return;
    }
    onClose();
  }

  function updateField<K extends keyof ImportFormValues>(
    field: K,
    value: ImportFormValues[K],
  ): void {
    setForm((previous) => (previous ? { ...previous, [field]: value } : previous));
    setFieldErrors((previous) => {
      if (!(field in previous)) {
        return previous;
      }
      const next = { ...previous };
      delete next[field];
      return next;
    });
  }

  function togglePermission(permission: ToolPermissionId, checked: boolean): void {
    setForm((previous) => {
      if (!previous) {
        return previous;
      }
      const permissions = checked
        ? [...previous.permissions, permission]
        : previous.permissions.filter((item) => item !== permission);
      return { ...previous, permissions };
    });
    setFieldErrors((previous) => {
      if (!previous.permissions) {
        return previous;
      }
      const next = { ...previous };
      delete next.permissions;
      return next;
    });
  }

  function focusFirstError(errors: Record<string, string>): void {
    const first = Object.keys(errors)[0];
    if (!first) {
      return;
    }
    const targetId = FIELD_INPUT_IDS[first];
    if (!targetId) {
      return;
    }
    const target = document.getElementById(targetId);
    if (!target) {
      return;
    }
    window.requestAnimationFrame(() => {
      target.scrollIntoView({ block: "center", behavior: "smooth" });
      target.focus({ preventScroll: true });
    });
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!artifact || !form || importing) {
      return;
    }
    const result = validateImportForm(artifact.inspection, form);
    if (!result.ok) {
      setFieldErrors(result.fieldErrors);
      setFormError(
        result.formError ??
          (Object.keys(result.fieldErrors).length > 0
            ? "请修正标红的字段后再导入。"
            : "无法导入该工具，请检查元数据和入口文件。"),
      );
      focusFirstError(result.fieldErrors);
      return;
    }
    setImporting(true);
    setFormError(null);
    setFieldErrors({});
    try {
      await onImport({
        manifest: result.manifest,
        files: result.files,
        fileName: artifact.fileName,
      });
      onClose();
    } catch (caught) {
      setFormError(errorMessage(caught));
    } finally {
      setImporting(false);
    }
  }

  const dropDisabled = parsing || importing;

  const footer = artifact ? (
    <>
      <button type="button" className="btn btn-secondary" onClick={handleClose} disabled={importing}>
        取消
      </button>
      <button
        type="submit"
        form="import-tool-form"
        className="btn btn-primary"
        disabled={importing || parsing || !form}
      >
        {importing ? <Spinner size={16} /> : <Upload size={16} />}
        {importing ? "导入中…" : existing ? "覆盖导入" : "导入工具"}
      </button>
    </>
  ) : (
    <button type="button" className="btn btn-secondary" onClick={handleClose} disabled={parsing}>
      取消
    </button>
  );

  return (
    <Modal
      open={open}
      onClose={handleClose}
      title="导入工具"
      description={
        artifact
          ? "确认元数据后，工具将保存在这台设备上。"
          : "支持 ZIP 工具包和单文件 HTML。工具默认不内置，导入即安装。"
      }
      size="lg"
      closeDisabled={parsing || importing}
      footer={footer}
    >
      <input
        ref={fileInputRef}
        type="file"
        accept=".zip,.html,.htm"
        hidden
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = "";
          if (file) {
            void handleFile(file);
          }
        }}
      />

      {!artifact ? (
        <>
          <button
            type="button"
            className={`dropzone${dragActive ? " is-dragging" : ""}`}
            onClick={() => {
              if (!dropDisabled) {
                fileInputRef.current?.click();
              }
            }}
            onDragOver={(event: DragEvent<HTMLButtonElement>) => {
              event.preventDefault();
              if (!dropDisabled) {
                setDragActive(true);
              }
            }}
            onDragLeave={() => setDragActive(false)}
            onDrop={(event: DragEvent<HTMLButtonElement>) => {
              event.preventDefault();
              setDragActive(false);
              if (dropDisabled) {
                return;
              }
              const files = Array.from(event.dataTransfer.files);
              if (files.length > 1) {
                setFileError("一次只能导入一个文件。");
                return;
              }
              if (files[0]) {
                void handleFile(files[0]);
              }
            }}
            disabled={dropDisabled}
          >
            <span className="dropzone-icon" aria-hidden="true">
              {parsing ? <Spinner size={28} /> : <Upload size={28} />}
            </span>
            <strong>{parsing ? "正在读取并校验文件…" : "拖入 ZIP 或 HTML 文件"}</strong>
            <span className="dropzone-copy">
              {parsing ? "请稍候" : "或点击选择文件。一次导入一个工具。"}
            </span>
            <span className="dropzone-formats">
              <span>ZIP</span>
              <span>HTML</span>
            </span>
          </button>

          {fileError ? (
            <div className="notice notice--error" role="alert">
              <CircleAlert size={18} aria-hidden="true" />
              <p>{fileError}</p>
            </div>
          ) : null}

          <div className="import-guidance">
            <div className="import-guidance-item">
              <FileArchive size={18} aria-hidden="true" />
              <div>
                <strong>ZIP 工具包</strong>
                <p>
                  根目录放置 <code>tool.json</code> 与入口 HTML；缺少元数据时，可从{" "}
                  <code>index.html</code> 生成草稿并在下一步补全。
                </p>
              </div>
            </div>
            <div className="import-guidance-item">
              <FileCode2 size={18} aria-hidden="true" />
              <div>
                <strong>单文件 HTML</strong>
                <p>
                  在 <code>&lt;head&gt;</code> 中嵌入{" "}
                  <code>&lt;script id="alp0-tool-manifest" type="application/json"&gt;</code>{" "}
                  元数据；没有元数据时可直接补全。
                </p>
              </div>
            </div>
            <div className="import-guidance-item">
              <Info size={18} aria-hidden="true" />
              <div>
                <strong>大小限制</strong>
                <p>
                  ZIP 最大 {formatBytes(TOOL_ARTIFACT_LIMITS.maxArchiveBytes)}，HTML 最大{" "}
                  {formatBytes(TOOL_ARTIFACT_LIMITS.maxHtmlBytes)}，ZIP 解压后不超过{" "}
                  {formatBytes(TOOL_ARTIFACT_LIMITS.maxUncompressedBytes)}。
                </p>
              </div>
            </div>
          </div>
        </>
      ) : null}

      {artifact && form && inspection ? (
        <form id="import-tool-form" className="import-form" onSubmit={handleSubmit} noValidate>
          <div className="import-file-summary">
            <span className="import-file-icon" aria-hidden="true">
              {artifact.format === "zip" ? <FileArchive size={22} /> : <FileCode2 size={22} />}
            </span>
            <div className="import-file-text">
              <strong>{artifact.fileName}</strong>
              <span>
                {formatToolFormat(artifact.format)} · {formatBytes(artifact.bytes.byteLength)}
              </span>
            </div>
            <button
              type="button"
              className="btn btn-quiet btn-sm"
              onClick={resetToPick}
              disabled={importing || parsing}
            >
              更换文件
            </button>
          </div>

          {!inspection.manifestPresent ? (
            <div className="notice notice--warning">
              <Info size={18} aria-hidden="true" />
              <p>文件中没有工具元数据，已生成草稿。请补全元数据后再导入。</p>
            </div>
          ) : inspection.embeddedManifest && inspection.issues.length === 0 ? (
            <div className="notice notice--success">
              <CheckCircle2 size={18} aria-hidden="true" />
              <p>已读取文件内的工具元数据，可以在导入前调整。</p>
            </div>
          ) : (
            <div className="notice notice--warning">
              <CircleAlert size={18} aria-hidden="true" />
              <p>
                文件内元数据需要调整：
                {inspection.issues
                  .slice(0, 3)
                  .map((issue) => issue.message)
                  .join("；")}
                {inspection.issues.length > 3 ? "…" : ""}
              </p>
            </div>
          )}

          {inspection.warnings.length > 0 ? (
            <div className="notice notice--info">
              <Info size={18} aria-hidden="true" />
              <p>{inspection.warnings.join(" ")}</p>
            </div>
          ) : null}

          {existing ? (
            <div className="notice notice--warning">
              <CircleAlert size={18} aria-hidden="true" />
              <p>
                本机已安装 ID 为 <code>{existing.id}</code> 的工具（v
                {existing.manifest.version}）。继续导入会覆盖本地版本。
              </p>
            </div>
          ) : null}

          <div className="import-form-heading">
            <div>
              <h3>工具元数据</h3>
              <p>字段遵循工具规范 v1。留空的详细说明不会写入元数据。</p>
            </div>
            <span className="badge">{formatToolFormat(artifact.format)}</span>
          </div>

          {formError ? (
            <div className="notice notice--error" role="alert">
              <CircleAlert size={18} aria-hidden="true" />
              <p>{formError}</p>
            </div>
          ) : null}

          <div className="form-grid">
            <div className="field">
              <label htmlFor="import-name">名称</label>
              <input
                id="import-name"
                value={form.name}
                onChange={(event) => updateField("name", event.target.value)}
                maxLength={40}
                aria-invalid={Boolean(fieldErrors.name)}
                aria-describedby={fieldErrors.name ? "import-name-error" : undefined}
                autoComplete="off"
              />
              {fieldErrors.name ? (
                <p id="import-name-error" className="field-error" role="alert">
                  {fieldErrors.name}
                </p>
              ) : null}
            </div>

            <div className="field">
              <label htmlFor="import-id">工具 ID</label>
              <input
                id="import-id"
                className="mono"
                value={form.id}
                onChange={(event) => updateField("id", event.target.value)}
                maxLength={48}
                aria-invalid={Boolean(fieldErrors.id)}
                aria-describedby={fieldErrors.id ? "import-id-error" : "import-id-hint"}
                autoComplete="off"
                spellCheck={false}
              />
              {fieldErrors.id ? (
                <p id="import-id-error" className="field-error" role="alert">
                  {fieldErrors.id}
                </p>
              ) : (
                <p id="import-id-hint" className="field-hint">
                  小写 kebab-case，发布后不要修改。
                </p>
              )}
            </div>

            <div className="field">
              <label htmlFor="import-version">版本</label>
              <input
                id="import-version"
                className="mono"
                value={form.version}
                onChange={(event) => updateField("version", event.target.value)}
                maxLength={80}
                aria-invalid={Boolean(fieldErrors.version)}
                aria-describedby={fieldErrors.version ? "import-version-error" : "import-version-hint"}
                autoComplete="off"
                spellCheck={false}
              />
              {fieldErrors.version ? (
                <p id="import-version-error" className="field-error" role="alert">
                  {fieldErrors.version}
                </p>
              ) : (
                <p id="import-version-hint" className="field-hint">
                  语义化版本，例如 1.0.0 或 1.1.0-beta.1。
                </p>
              )}
            </div>

            <div className="field">
              <label htmlFor="import-category">分类</label>
              <select
                id="import-category"
                value={form.category}
                onChange={(event) => updateField("category", event.target.value as ToolCategoryId)}
                aria-invalid={Boolean(fieldErrors.category)}
                aria-describedby={fieldErrors.category ? "import-category-error" : undefined}
              >
                {TOOL_CATEGORIES.map((category) => (
                  <option key={category.id} value={category.id}>
                    {category.label}
                  </option>
                ))}
              </select>
              {fieldErrors.category ? (
                <p id="import-category-error" className="field-error" role="alert">
                  {fieldErrors.category}
                </p>
              ) : null}
            </div>

            <div className="field field--full">
              <label htmlFor="import-tags">标签</label>
              <input
                id="import-tags"
                value={form.tags}
                onChange={(event) => updateField("tags", event.target.value)}
                aria-invalid={Boolean(fieldErrors.tags)}
                aria-describedby={fieldErrors.tags ? "import-tags-error" : "import-tags-hint"}
                autoComplete="off"
              />
              {fieldErrors.tags ? (
                <p id="import-tags-error" className="field-error" role="alert">
                  {fieldErrors.tags}
                </p>
              ) : (
                <p id="import-tags-hint" className="field-hint">
                  至少 1 个、最多 8 个。用逗号或空格分隔；标签使用小写字母、数字、中文或连字符。
                </p>
              )}
            </div>

            <div className="field field--full">
              <label htmlFor="import-summary">简介</label>
              <input
                id="import-summary"
                value={form.summary}
                onChange={(event) => updateField("summary", event.target.value)}
                maxLength={100}
                aria-invalid={Boolean(fieldErrors.summary)}
                aria-describedby={fieldErrors.summary ? "import-summary-error" : "import-summary-hint"}
                autoComplete="off"
              />
              {fieldErrors.summary ? (
                <p id="import-summary-error" className="field-error" role="alert">
                  {fieldErrors.summary}
                </p>
              ) : (
                <p id="import-summary-hint" className="field-hint">
                  一句话说明这个工具能做什么，最多 100 个字符。
                </p>
              )}
            </div>

            <div className="field">
              <label htmlFor="import-author">作者</label>
              <input
                id="import-author"
                value={form.author}
                onChange={(event) => updateField("author", event.target.value)}
                maxLength={60}
                aria-invalid={Boolean(fieldErrors.author)}
                aria-describedby={fieldErrors.author ? "import-author-error" : undefined}
                autoComplete="off"
              />
              {fieldErrors.author ? (
                <p id="import-author-error" className="field-error" role="alert">
                  {fieldErrors.author}
                </p>
              ) : null}
            </div>

            <div className="field">
              <label htmlFor="import-license">许可证</label>
              <input
                id="import-license"
                value={form.license}
                onChange={(event) => updateField("license", event.target.value)}
                maxLength={40}
                aria-invalid={Boolean(fieldErrors.license)}
                aria-describedby={fieldErrors.license ? "import-license-error" : undefined}
                autoComplete="off"
              />
              {fieldErrors.license ? (
                <p id="import-license-error" className="field-error" role="alert">
                  {fieldErrors.license}
                </p>
              ) : null}
            </div>

            <div className="field field--full">
              <label htmlFor="import-description">详细说明（可选）</label>
              <textarea
                id="import-description"
                rows={3}
                value={form.description}
                onChange={(event) => updateField("description", event.target.value)}
                aria-invalid={Boolean(fieldErrors.description)}
                aria-describedby={fieldErrors.description ? "import-description-error" : undefined}
              />
              {fieldErrors.description ? (
                <p id="import-description-error" className="field-error" role="alert">
                  {fieldErrors.description}
                </p>
              ) : null}
            </div>

            <div className="field">
              <label htmlFor="import-min-version">最低工具箱版本</label>
              <input
                id="import-min-version"
                className="mono"
                value={form.minToolboxVersion}
                onChange={(event) => updateField("minToolboxVersion", event.target.value)}
                maxLength={80}
                aria-invalid={Boolean(fieldErrors.minToolboxVersion)}
                autoComplete="off"
                spellCheck={false}
              />
              {fieldErrors.minToolboxVersion ? (
                <p id="import-min-version-error" className="field-error" role="alert">
                  {fieldErrors.minToolboxVersion}
                </p>
              ) : null}
            </div>

            <div className="field">
              <label htmlFor="import-entry">入口文件</label>
              {artifact.format === "zip" && inspection.entryOptions.length > 0 ? (
                <select
                  id="import-entry"
                  value={form.entry}
                  onChange={(event) => updateField("entry", event.target.value)}
                  aria-invalid={Boolean(fieldErrors.entry)}
                  aria-describedby={fieldErrors.entry ? "import-entry-error" : "import-entry-hint"}
                >
                  {inspection.entryOptions.map((option) => (
                    <option key={option} value={option}>
                      {option}
                    </option>
                  ))}
                </select>
              ) : (
                <input
                  id="import-entry"
                  className="mono"
                  value={form.entry}
                  readOnly
                  aria-invalid={Boolean(fieldErrors.entry)}
                  aria-describedby={fieldErrors.entry ? "import-entry-error" : "import-entry-hint"}
                />
              )}
              {fieldErrors.entry ? (
                <p id="import-entry-error" className="field-error" role="alert">
                  {fieldErrors.entry}
                </p>
              ) : (
                <p id="import-entry-hint" className="field-hint">
                  {artifact.format === "zip"
                    ? "工具启动时加载的 HTML 文件。"
                    : "单文件 HTML 的入口固定为这个文件。"}
                </p>
              )}
            </div>

            <fieldset
              id="import-permissions"
              className="field field--full permission-fieldset"
              tabIndex={-1}
              aria-describedby={fieldErrors.permissions ? "import-permissions-error" : undefined}
            >
              <legend>权限</legend>
              <div className="permission-options">
                {TOOL_PERMISSIONS.map((permission) => {
                  const Icon = PERMISSION_ICONS[permission.id];
                  const checked = form.permissions.includes(permission.id);
                  return (
                    <label
                      key={permission.id}
                      className={`permission-option${checked ? " is-checked" : ""}`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={(event) => togglePermission(permission.id, event.target.checked)}
                        id={`import-permission-${permission.id}`}
                      />
                      <span className="permission-option-icon" aria-hidden="true">
                        <Icon size={16} />
                      </span>
                      <span className="permission-option-text">
                        <strong>{permission.label}</strong>
                        <small>{permission.description}</small>
                      </span>
                    </label>
                  );
                })}
              </div>
              {fieldErrors.permissions ? (
                <p id="import-permissions-error" className="field-error" role="alert">
                  {fieldErrors.permissions}
                </p>
              ) : null}
            </fieldset>
          </div>
        </form>
      ) : null}
    </Modal>
  );
}
