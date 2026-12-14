import type { ToolCategoryId } from "@alp0/tool-core";
import { CATEGORY_VISUALS } from "../lib/category-visuals";

const ICON_SIZES = {
  sm: 15,
  md: 19,
  lg: 24,
  xl: 30,
} as const;

export function CategoryIcon({
  category,
  size = "md",
}: {
  category: ToolCategoryId;
  size?: keyof typeof ICON_SIZES;
}) {
  const Icon = CATEGORY_VISUALS[category].icon;
  return (
    <span
      className={`category-icon category-icon--${size} cat-${category}`}
      aria-hidden="true"
    >
      <Icon size={ICON_SIZES[size]} strokeWidth={1.8} />
    </span>
  );
}

export function CategoryAllIcon({ size = "sm" }: { size?: "sm" | "md" }) {
  return (
    <span
      className={`category-icon category-icon--${size} category-icon--all`}
      aria-hidden="true"
    >
      <span />
      <span />
      <span />
      <span />
    </span>
  );
}
