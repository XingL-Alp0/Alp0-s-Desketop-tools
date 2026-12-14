export interface ToolCategoryDefinition {
  id: string;
  label: string;
  description: string;
}

/**
 * Canonical categories. A tool has exactly one category; this list is part of the
 * tool spec, so keep IDs stable when tools are already published.
 */
export const TOOL_CATEGORIES = [
  {
    id: "developer",
    label: "开发工具",
    description: "调试、格式化、编码、生成器等开发者日常工具。",
  },
  {
    id: "text",
    label: "文本处理",
    description: "文本转换、写作辅助、排版与内容整理。",
  },
  {
    id: "media",
    label: "图像媒体",
    description: "图片、音频、视频与图形素材相关的小工具。",
  },
  {
    id: "productivity",
    label: "效率办公",
    description: "笔记、清单、时间管理与办公流程辅助。",
  },
  {
    id: "utility",
    label: "系统实用",
    description: "日常计算、系统信息、文件处理等通用实用工具。",
  },
  {
    id: "security",
    label: "安全隐私",
    description: "加密、脱敏、密码与隐私保护相关工具。",
  },
  {
    id: "education",
    label: "教育学习",
    description: "学习辅助、知识整理、交互式演示。",
  },
  {
    id: "lifestyle",
    label: "生活娱乐",
    description: "生活记录、趣味互动、轻量休闲工具。",
  },
  {
    id: "other",
    label: "其他",
    description: "暂时无法归入以上分类的工具。",
  },
] as const satisfies readonly ToolCategoryDefinition[];

export type ToolCategoryId = (typeof TOOL_CATEGORIES)[number]["id"];

export const TOOL_CATEGORY_IDS = TOOL_CATEGORIES.map((category) => category.id) as [
  ToolCategoryId,
  ...ToolCategoryId[],
];

export function isToolCategoryId(value: string): value is ToolCategoryId {
  return TOOL_CATEGORIES.some((category) => category.id === value);
}

export function getToolCategory(id: ToolCategoryId) {
  const category = TOOL_CATEGORIES.find((item) => item.id === id);
  if (!category) {
    throw new Error(`未知的工具分类：${id}`);
  }
  return category;
}

export type ToolCategory = (typeof TOOL_CATEGORIES)[number];
