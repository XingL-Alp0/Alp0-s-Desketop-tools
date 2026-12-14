import { CheckCircle2, CircleAlert, Info, X } from "lucide-react";
import type { ToastItem } from "../lib/toast";

const TONE_ICONS = {
  success: CheckCircle2,
  error: CircleAlert,
  info: Info,
} as const;

export function Toaster({
  toasts,
  onDismiss,
}: {
  toasts: ToastItem[];
  onDismiss: (id: number) => void;
}) {
  if (toasts.length === 0) {
    return null;
  }
  return (
    <div className="toaster" aria-live="polite" aria-atomic="false">
      {toasts.map((toast) => {
        const Icon = TONE_ICONS[toast.tone];
        return (
          <div
            key={toast.id}
            className={`toast toast--${toast.tone}`}
            role={toast.tone === "error" ? "alert" : "status"}
          >
            <span className="toast-icon" aria-hidden="true">
              <Icon size={18} />
            </span>
            <p className="toast-message">{toast.message}</p>
            <button
              type="button"
              className="toast-close"
              onClick={() => onDismiss(toast.id)}
              aria-label="关闭提示"
              title="关闭"
            >
              <X size={15} />
            </button>
          </div>
        );
      })}
    </div>
  );
}
