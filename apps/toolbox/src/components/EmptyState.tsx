import type { ReactNode } from "react";
import { EmptyArtwork } from "./EmptyArtwork";

interface EmptyStateProps {
  artwork?: boolean;
  eyebrow?: string;
  title: string;
  description: string;
  actions?: ReactNode;
  note?: ReactNode;
  compact?: boolean;
}

export function EmptyState({
  artwork = true,
  eyebrow,
  title,
  description,
  actions,
  note,
  compact = false,
}: EmptyStateProps) {
  return (
    <section className={`empty-state${compact ? " empty-state--compact" : ""}`}>
      {artwork ? <EmptyArtwork /> : null}
      {eyebrow ? <p className="eyebrow">{eyebrow}</p> : null}
      <h2 className="empty-title">{title}</h2>
      <p className="empty-description">{description}</p>
      {actions ? <div className="empty-actions">{actions}</div> : null}
      {note ? <div className="empty-note">{note}</div> : null}
    </section>
  );
}
