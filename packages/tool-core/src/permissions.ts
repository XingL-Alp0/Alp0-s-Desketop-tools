export const TOOL_PERMISSIONS = [
  {
    id: "network",
    label: "网络访问",
    description: "允许工具向外部网络发起请求；未声明时运行时默认禁止页面内的网络请求与远程资源加载。",
  },
  {
    id: "downloads",
    label: "下载文件",
    description: "允许工具触发文件下载。",
  },
  {
    id: "clipboard-read",
    label: "读取剪贴板",
    description: "允许工具读取系统剪贴板内容。",
  },
  {
    id: "clipboard-write",
    label: "写入剪贴板",
    description: "允许工具向系统剪贴板写入内容。",
  },
] as const;

export const TOOL_PERMISSION_IDS = TOOL_PERMISSIONS.map((permission) => permission.id) as [
  (typeof TOOL_PERMISSIONS)[number]["id"],
  ...(typeof TOOL_PERMISSIONS)[number]["id"][],
];

export type ToolPermissionId = (typeof TOOL_PERMISSIONS)[number]["id"];

export function isToolPermissionId(value: string): value is ToolPermissionId {
  return TOOL_PERMISSIONS.some((permission) => permission.id === value);
}

export function getToolPermission(id: ToolPermissionId) {
  const permission = TOOL_PERMISSIONS.find((item) => item.id === id);
  if (!permission) {
    throw new Error(`未知的工具权限：${id}`);
  }
  return permission;
}

export type ToolPermission = (typeof TOOL_PERMISSIONS)[number];
