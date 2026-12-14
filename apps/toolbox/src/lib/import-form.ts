import {
  TOOLBOX_VERSION,
  TOOL_PERMISSION_IDS,
  isToolCategoryId,
  isToolPermissionId,
  isCompatibleWithToolbox,
  prepareRuntimeFiles,
  validateToolManifest,
  type ToolArtifactReadResult,
  type ToolCategoryId,
  type ToolManifest,
  type ToolPermissionId,
} from "@alp0/tool-core";
import type { ToolIssue } from "@alp0/tool-core";

export interface ImportFormValues {
  id: string;
  name: string;
  version: string;
  category: ToolCategoryId;
  tags: string;
  summary: string;
  description: string;
  author: string;
  license: string;
  entry: string;
  minToolboxVersion: string;
  permissions: ToolPermissionId[];
}

export type ImportFormField = keyof ImportFormValues;

export type ImportFormValidation =
  | {
      ok: true;
      manifest: ToolManifest;
      files: Record<string, Uint8Array>;
      fieldErrors: Record<string, string>;
      formError: null;
    }
  | {
      ok: false;
      manifest: null;
      files: null;
      fieldErrors: Record<string, string>;
      formError: string | null;
    };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function asNonEmptyString(value: unknown): string | null {
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

function stripExtension(fileName: string): string {
  const base = fileName.split(/[\\/]/).pop() ?? fileName;
  const lastDot = base.lastIndexOf(".");
  return lastDot > 0 ? base.slice(0, lastDot) : base;
}

function stableHash(value: string): string {
  let hash = 2166136261;
  for (const character of value) {
    hash ^= character.codePointAt(0) ?? 0;
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(36);
}

/** Produces a valid ASCII kebab-case ID where possible, otherwise a stable fallback. */
export function slugifyToolId(input: string, fallbackSeed: string): string {
  let slug = input
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  if (slug.length > 48) {
    slug = slug.slice(0, 48).replace(/-+$/g, "");
  }
  if (slug.length >= 2) {
    return slug;
  }
  return `local-${stableHash(fallbackSeed)}`;
}

export function parseTagsInput(value: string): string[] {
  const seen = new Set<string>();
  const tags: string[] = [];
  for (const raw of value.split(/[\s,，、]+/u)) {
    const tag = raw.trim().replace(/^#+/, "").toLowerCase();
    if (!tag || seen.has(tag)) {
      continue;
    }
    seen.add(tag);
    tags.push(tag);
  }
  return tags;
}

export function initialImportForm(inspection: ToolArtifactReadResult): ImportFormValues {
  const embedded = inspection.embeddedManifest;
  const raw = isRecord(inspection.rawManifest) ? inspection.rawManifest : null;
  const fileName = inspection.fileName;
  const fallbackName = stripExtension(fileName).trim().slice(0, 40) || "未命名工具";

  const rawTags = embedded?.tags ?? (Array.isArray(raw?.tags) ? raw.tags : []);
  const tags = rawTags.filter((tag): tag is string => typeof tag === "string" && Boolean(tag.trim()));
  const permissions =
    embedded?.permissions ??
    (Array.isArray(raw?.permissions)
      ? raw.permissions.filter(
          (permission): permission is ToolPermissionId =>
            typeof permission === "string" && isToolPermissionId(permission),
        )
      : []);

  const rawCategory = embedded?.category ?? raw?.category;
  const category: ToolCategoryId =
    typeof rawCategory === "string" && isToolCategoryId(rawCategory) ? rawCategory : "other";

  const rawVersion = embedded?.version ?? asNonEmptyString(raw?.version) ?? "1.0.0";
  const rawId = embedded?.id ?? asNonEmptyString(raw?.id);
  const rawName = embedded?.name ?? asNonEmptyString(raw?.name) ?? fallbackName;
  const rawSummary =
    embedded?.summary ?? asNonEmptyString(raw?.summary) ?? `从 ${fileName} 导入的工具`;
  const rawAuthor = embedded?.author ?? asNonEmptyString(raw?.author) ?? "本地导入";
  const rawLicense = embedded?.license ?? asNonEmptyString(raw?.license) ?? "UNLICENSED";
  const rawDescription =
    embedded?.description ?? (typeof raw?.description === "string" ? raw.description : "");
  const rawEntry =
    embedded?.entry ??
    (typeof raw?.entry === "string" && inspection.entryOptions.includes(raw.entry)
      ? raw.entry
      : inspection.entry);
  const rawMinVersion =
    embedded?.minToolboxVersion ??
    asNonEmptyString(raw?.minToolboxVersion) ??
    TOOLBOX_VERSION;

  return {
    id: rawId ?? slugifyToolId(rawName, fileName),
    name: rawName.trim().slice(0, 40) || fallbackName,
    version: rawVersion,
    category,
    tags: tags.length > 0 ? tags.slice(0, 8).join(", ") : "imported",
    summary: rawSummary.trim().slice(0, 100) || `从 ${fileName} 导入的工具`,
    description: rawDescription,
    author: rawAuthor.trim().slice(0, 60) || "本地导入",
    license: rawLicense.trim().slice(0, 40) || "UNLICENSED",
    entry: rawEntry || inspection.entry || "index.html",
    minToolboxVersion: rawMinVersion,
    permissions,
  };
}

function addFieldError(
  errors: Record<string, string>,
  field: string,
  message: string,
): void {
  errors[field] = errors[field] ? `${errors[field]}；${message}` : message;
}

function mapManifestIssues(issues: readonly ToolIssue[]): {
  fieldErrors: Record<string, string>;
  formErrors: string[];
} {
  const fieldErrors: Record<string, string> = {};
  const formErrors: string[] = [];
  const editableFields = new Set<string>([
    "id",
    "name",
    "version",
    "category",
    "tags",
    "summary",
    "description",
    "author",
    "license",
    "entry",
    "minToolboxVersion",
    "permissions",
  ]);

  for (const issue of issues) {
    const field = issue.path.split(".")[0] ?? "";
    if (editableFields.has(field)) {
      addFieldError(fieldErrors, field, issue.message);
    } else {
      formErrors.push(issue.message);
    }
  }
  return { fieldErrors, formErrors };
}

export function validateImportForm(
  inspection: ToolArtifactReadResult,
  values: ImportFormValues,
): ImportFormValidation {
  const tags = parseTagsInput(values.tags);
  const permissions = TOOL_PERMISSION_IDS.filter((permission) =>
    values.permissions.includes(permission),
  );
  const candidate = {
    schemaVersion: 1,
    id: values.id.trim(),
    name: values.name.trim(),
    version: values.version.trim(),
    format: inspection.format,
    category: values.category,
    tags,
    summary: values.summary.trim(),
    ...(values.description.trim() ? { description: values.description.trim() } : {}),
    author: values.author.trim(),
    license: values.license.trim(),
    entry: values.entry.trim(),
    minToolboxVersion: values.minToolboxVersion.trim(),
    permissions,
  };

  const validation = validateToolManifest(candidate);
  const mapped = mapManifestIssues(validation.issues);
  const fieldErrors = mapped.fieldErrors;
  const formErrors = mapped.formErrors;

  if (!inspection.files[values.entry.trim()]) {
    addFieldError(fieldErrors, "entry", "所选入口文件不存在于工具包中");
  }
  if (!inspection.entryOptions.includes(values.entry.trim())) {
    addFieldError(fieldErrors, "entry", "入口文件必须是工具包内的 .html 文件");
  }
  if (
    validation.ok &&
    !isCompatibleWithToolbox(validation.manifest.minToolboxVersion, TOOLBOX_VERSION)
  ) {
    addFieldError(
      fieldErrors,
      "minToolboxVersion",
      `需要工具箱 v${validation.manifest.minToolboxVersion} 或更高版本，当前为 v${TOOLBOX_VERSION}`,
    );
  }

  if (!validation.ok || Object.keys(fieldErrors).length > 0 || formErrors.length > 0) {
    return {
      ok: false,
      manifest: null,
      files: null,
      fieldErrors,
      formError: formErrors.length > 0 ? formErrors.join("；") : null,
    };
  }

  try {
    const files = prepareRuntimeFiles(validation.manifest, inspection.files);
    return {
      ok: true,
      manifest: validation.manifest,
      files,
      fieldErrors: {},
      formError: null,
    };
  } catch (error) {
    return {
      ok: false,
      manifest: null,
      files: null,
      fieldErrors,
      formError: error instanceof Error ? error.message : "无法准备工具文件",
    };
  }
}
