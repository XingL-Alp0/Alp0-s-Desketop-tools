import { Clipboard, Download, Wifi, type LucideIcon } from "lucide-react";
import type { ToolPermissionId } from "@alp0/tool-core";

export const PERMISSION_ICONS: Record<ToolPermissionId, LucideIcon> = {
  network: Wifi,
  downloads: Download,
  "clipboard-read": Clipboard,
  "clipboard-write": Clipboard,
};
