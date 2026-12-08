import { CircleAlert, CircleCheck, Info, X } from "lucide-react";
import { useAppStore } from "../lib/store";

const tones = {
  success: {
    icon: CircleCheck,
    className: "text-fg bg-panel-3",
  },
  error: {
    icon: CircleAlert,
    className: "text-danger bg-danger-soft",
  },
  info: {
    icon: Info,
    className: "text-muted bg-panel-3",
  },
};

export function Toasts() {
  const toasts = useAppStore((state) => state.toasts);
  const dismiss = useAppStore((state) => state.dismissToast);

  return (
    <div
      className="pointer-events-none fixed bottom-4 right-4 z-[90] flex w-[340px] flex-col gap-2"
      aria-live="polite"
      aria-atomic="false"
    >
      {toasts.map((toast) => {
        const tone = tones[toast.tone];
        const Icon = tone.icon;
        return (
          <div
            key={toast.id}
            className="animate-rise-in pointer-events-auto flex items-start gap-3 rounded-lg border border-line-strong bg-panel px-3.5 py-3 shadow-[0_8px_24px_-12px_rgba(0,0,0,0.28)]"
            role="status"
          >
            <span
              className={`mt-px grid size-6 shrink-0 place-items-center rounded ${tone.className}`}
            >
              <Icon size={14} strokeWidth={1.9} />
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-[12.5px] font-semibold leading-5">{toast.title}</p>
              {toast.message ? (
                <p className="mt-0.5 text-[11.5px] leading-[1.45] text-muted">{toast.message}</p>
              ) : null}
            </div>
            <button
              type="button"
              onClick={() => dismiss(toast.id)}
              className="grid size-6 shrink-0 place-items-center rounded text-subtle transition-colors hover:bg-panel-3 hover:text-fg"
              aria-label="Dismiss notification"
            >
              <X size={13} />
            </button>
          </div>
        );
      })}
    </div>
  );
}
