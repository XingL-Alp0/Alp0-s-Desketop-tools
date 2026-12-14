import type { ToolManifest, ToolRelease } from "@alp0/tool-core";

export type ToolSourceInfo =
  | {
      type: "release";
      repository: string;
      releaseTag: string;
      releaseUrl: string;
    }
  | {
      type: "import";
      fileName: string;
    };

export interface InstalledTool {
  id: string;
  manifest: ToolManifest;
  source: ToolSourceInfo;
  installedAt: string;
  updatedAt: string;
}

export type BusyAction = "install" | "remove" | "import";

export interface ToolDetailsTarget {
  manifest: ToolManifest;
  installed?: InstalledTool | null;
  release?: ToolRelease | null;
}
