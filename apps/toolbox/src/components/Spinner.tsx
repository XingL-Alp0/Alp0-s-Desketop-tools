import { LoaderCircle } from "lucide-react";

export function Spinner({ size = 18, className }: { size?: number; className?: string }) {
  return (
    <LoaderCircle
      size={size}
      className={`spin${className ? ` ${className}` : ""}`}
      aria-hidden="true"
    />
  );
}
