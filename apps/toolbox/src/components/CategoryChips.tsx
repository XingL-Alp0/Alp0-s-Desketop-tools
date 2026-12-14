import { TOOL_CATEGORIES } from "@alp0/tool-core";
import type { CategoryCounts, CategoryFilter } from "../lib/category-filter";

interface CategoryChipsProps {
  value: CategoryFilter;
  counts: CategoryCounts;
  onChange: (value: CategoryFilter) => void;
}

export function CategoryChips({ value, counts, onChange }: CategoryChipsProps) {
  return (
    <div className="category-chips" role="group" aria-label="按分类筛选">
      <button
        type="button"
        className={`category-chip${value === "all" ? " is-active" : ""}`}
        aria-pressed={value === "all"}
        onClick={() => onChange("all")}
      >
        <span>全部</span>
        <span className="category-chip-count">{counts.all}</span>
      </button>
      {TOOL_CATEGORIES.map((category) => (
        <button
          key={category.id}
          type="button"
          className={`category-chip${value === category.id ? " is-active" : ""}`}
          aria-pressed={value === category.id}
          onClick={() => onChange(category.id)}
        >
          <span className={`category-dot cat-${category.id}`} aria-hidden="true" />
          <span>{category.label}</span>
          <span className="category-chip-count">{counts[category.id]}</span>
        </button>
      ))}
    </div>
  );
}
