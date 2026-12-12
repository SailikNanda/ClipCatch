import { useState, type ReactNode } from "react";

export function Switch({
  checked,
  onChange,
  label,
  disabled = false,
}: {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label: string;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={`relative inline-flex h-[22px] w-[38px] shrink-0 items-center rounded-full border p-[2px] transition-colors duration-150 ${
        checked
          ? "border-brand-strong bg-brand-strong"
          : "border-line-strong bg-panel-3"
      } disabled:cursor-not-allowed disabled:opacity-50`}
    >
      <span
        aria-hidden="true"
        className={`block size-4 rounded-full shadow-[0_1px_2px_rgba(0,0,0,0.18)] transition-transform duration-150 ${
          checked ? "translate-x-[16px] bg-on-brand" : "translate-x-0 bg-subtle"
        }`}
      />
    </button>
  );
}

export function SettingRow({
  title,
  description,
  children,
  stack = false,
}: {
  title: string;
  description?: string;
  children: ReactNode;
  stack?: boolean;
}) {
  const heading = (
    <div className="min-w-0 flex-1">
      <p className="text-[13px] font-medium text-fg">{title}</p>
      {description ? (
        <p className="mt-0.5 max-w-[420px] text-[12px] leading-[1.5] text-muted">
          {description}
        </p>
      ) : null}
    </div>
  );

  if (stack) {
    return (
      <div className="border-b border-line py-4 last:border-b-0">
        {heading}
        <div className="mt-3 flex items-center">{children}</div>
      </div>
    );
  }

  return (
    <div className="flex items-center gap-6 border-b border-line py-4 last:border-b-0">
      {heading}
      <div className="flex shrink-0 items-center">{children}</div>
    </div>
  );
}

export function SettingsSection({
  title,
  description,
  children,
}: {
  title: string;
  description?: string;
  children: ReactNode;
}) {
  return (
    <section className="mb-6 last:mb-0">
      <h3 className="text-[12px] font-semibold text-fg">{title}</h3>
      {description ? (
        <p className="mt-1 text-[12px] leading-[1.5] text-muted">{description}</p>
      ) : null}
      <div className="mt-2">{children}</div>
    </section>
  );
}

export function Keys({ parts }: { parts: string[] }) {
  return (
    <span className="inline-flex items-center gap-1">
      {parts.map((part) => (
        <kbd key={part} className="kbd">
          {part}
        </kbd>
      ))}
    </span>
  );
}

export function ConfirmAction({
  label,
  confirmLabel,
  description,
  onConfirm,
  tone = "danger",
}: {
  label: string;
  confirmLabel: string;
  description?: string;
  onConfirm: () => void | Promise<void>;
  tone?: "danger" | "brand";
}) {
  const [armed, setArmed] = useState(false);
  const [busy, setBusy] = useState(false);

  if (!armed) {
    return (
      <button
        type="button"
        onClick={() => setArmed(true)}
        className={`rounded-md border px-3 py-1.5 text-[12px] font-medium transition-colors duration-150 ${
          tone === "danger"
            ? "border-line-strong text-danger hover:bg-danger-soft"
            : "border-line-strong text-fg hover:bg-panel-3"
        }`}
      >
        {label}
      </button>
    );
  }

  return (
    <div className="flex items-center gap-2">
      {description ? (
        <span className="max-w-[220px] text-[11.5px] leading-tight text-muted">
          {description}
        </span>
      ) : null}
      <button
        type="button"
        disabled={busy}
        onClick={async () => {
          setBusy(true);
          try {
            await onConfirm();
          } finally {
            setBusy(false);
            setArmed(false);
          }
        }}
        className="rounded-md bg-danger px-3 py-1.5 text-[12px] font-semibold text-white transition-opacity hover:opacity-90 disabled:opacity-60"
      >
        {busy ? "Working…" : confirmLabel}
      </button>
      <button
        type="button"
        onClick={() => setArmed(false)}
        className="rounded-md px-2 py-1.5 text-[12px] font-medium text-muted transition-colors hover:bg-panel-3 hover:text-fg"
      >
        Cancel
      </button>
    </div>
  );
}
