import { DEFAULT_TOOL_REPOSITORY, normalizeRepository } from "@alp0/tool-core";
import { readStorageItem, writeStorageItem } from "./storage";

export interface AppConfig {
  repository: string;
  token: string;
}

export const DEFAULT_CONFIG: AppConfig = {
  repository: DEFAULT_TOOL_REPOSITORY,
  token: "",
};

const CONFIG_STORAGE_KEY = "alp0-toolbox:config:v1";

export function loadConfig(): AppConfig {
  const raw = readStorageItem(CONFIG_STORAGE_KEY);
  if (!raw) {
    return { ...DEFAULT_CONFIG };
  }
  try {
    const parsed = JSON.parse(raw) as { repository?: unknown; token?: unknown };
    const repository =
      typeof parsed.repository === "string" ? normalizeRepository(parsed.repository) : null;
    const token = typeof parsed.token === "string" ? parsed.token.trim() : "";
    return {
      repository: repository ?? DEFAULT_CONFIG.repository,
      token,
    };
  } catch {
    return { ...DEFAULT_CONFIG };
  }
}

export function saveConfig(config: AppConfig): boolean {
  return writeStorageItem(
    CONFIG_STORAGE_KEY,
    JSON.stringify({ repository: config.repository, token: config.token }),
  );
}
