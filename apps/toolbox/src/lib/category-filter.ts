import type { ToolCategoryId } from "@alp0/tool-core";

export type CategoryFilter = ToolCategoryId | "all";
export type CategoryCounts = Record<CategoryFilter, number>;

export const ALL_CATEGORY: CategoryFilter = "all";

const CATEGORY_IDS: ToolCategoryId[] = [
  "developer",
  "text",
  "media",
  "productivity",
  "utility",
  "security",
  "education",
  "lifestyle",
  "other",
];

export function countCategories(categories: Iterable<ToolCategoryId>): CategoryCounts {
  const counts = { all: 0 } as CategoryCounts;
  for (const id of CATEGORY_IDS) {
    counts[id] = 0;
  }
  for (const category of categories) {
    counts[category] += 1;
    counts.all += 1;
  }
  return counts;
}
