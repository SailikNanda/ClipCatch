import { CircleAlert, CircleCheck, Info, X } from "lucide-react";
import { useAppStore } from "../lib/store";

const tones = {
  success: {
    icon: CircleCheck,
    className: "text-emerald-500 bg-emerald-500/10",
  },
  error: {
    icon: CircleAlert,
    className: "text-rose-500 bg-rose-500/10",
  },
  info: {
    icon: Info,
    className: "text-sky-500 bg-sky-500/10",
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
            className="animate-rise-in pointer-events-auto flex items-start gap-3 rounded-xl border border-line bg-panel px-3.5 py-3 shadow-none"
            role="status"
          >
            <span
              className={`mt-px grid size-6 shrink-0 place-items-center rounded-md ${tone.className}`}
            >
              <Icon size={15} strokeWidth={2} />
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-[13px] font-semibold leading-5">{toast.title}</p>
              {toast.message ? (
                <p className="mt-0.5 text-[12px] leading-[1.45] text-muted">{toast.message}</p>
              ) : null}
            </div>
            <button
              type="button"
              onClick={() => dismiss(toast.id)}
              className="grid size-6 shrink-0 place-items-center rounded-md text-subtle transition-colors hover:bg-panel-3 hover:text-fg"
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
