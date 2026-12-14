import { Search } from "lucide-react";

export function FilterEmpty({ onClear }: { onClear: () => void }) {
  return (
    <div className="filter-empty">
      <span className="filter-empty-icon" aria-hidden="true">
        <Search size={22} />
      </span>
      <h3>没有符合条件的工具</h3>
      <p>换个关键词，或清除当前筛选。</p>
      <button type="button" className="btn btn-secondary btn-sm" onClick={onClear}>
        清除筛选
      </button>
    </div>
  );
}
