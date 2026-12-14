export function ToolGridSkeleton({ count = 6 }: { count?: number }) {
  return (
    <div className="tool-grid" aria-hidden="true">
      {Array.from({ length: count }, (_, index) => (
        <div key={index} className="tool-card tool-card--skeleton">
          <div className="skeleton-row">
            <span className="skeleton skeleton--icon" />
            <span className="skeleton skeleton--badge" />
          </div>
          <span className="skeleton skeleton--title" />
          <span className="skeleton skeleton--line" />
          <span className="skeleton skeleton--line skeleton--short" />
          <div className="skeleton-row skeleton-row--bottom">
            <span className="skeleton skeleton--pill" />
            <span className="skeleton skeleton--pill" />
          </div>
        </div>
      ))}
    </div>
  );
}
