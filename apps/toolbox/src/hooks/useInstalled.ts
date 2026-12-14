import { useCallback, useEffect, useState } from "react";
import type { InstalledTool } from "../types";
import { listInstalledTools } from "../lib/db";
import { errorMessage } from "../lib/errors";

function sortInstalledTools(tools: InstalledTool[]): InstalledTool[] {
  return [...tools].sort((left, right) =>
    left.manifest.name.localeCompare(right.manifest.name, "zh-Hans-CN"),
  );
}

export function useInstalled() {
  const [tools, setTools] = useState<InstalledTool[]>([]);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    try {
      const list = await listInstalledTools();
      setTools(sortInstalledTools(list));
      setError(null);
    } catch (caught) {
      setError(errorMessage(caught));
      setTools([]);
    } finally {
      setReady(true);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  return { tools, ready, error, refresh };
}
