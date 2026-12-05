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
      className={`relative h-[22px] w-[38px] shrink-0 rounded-full border transition-colors duration-150 ${
        checked
          ? "border-brand-strong bg-brand-strong"
          : "border-line-strong bg-panel-3"
      }`}
    >
      <span
        className={`absolute top-[2px] size-4 rounded-full transition-transform duration-150 ${
          checked ? "translate-x-[18px] bg-[#04211e]" : "translate-x-[2px] bg-muted"
        }`}
      />
    </button>
  );
}

export function SettingRow({
  title,
  description,
  children,
  alignTop = false,
}: {
  title: string;
  description?: string;
  children: ReactNode;
  alignTop?: boolean;
}) {
  return (
    <div
      className={`flex gap-6 border-b border-line py-4 last:border-b-0 ${
        alignTop ? "items-start" : "items-center"
      }`}
    >
      <div className="min-w-0 flex-1">
        <p className="text-[13px] font-medium text-fg">{title}</p>
        {description ? (
          <p className="mt-0.5 max-w-[420px] text-[12px] leading-[1.5] text-muted">
            {description}
          </p>
        ) : null}
      </div>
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
      <h3 className="text-[11px] font-semibold uppercase tracking-[0.12em] text-subtle">
        {title}
      </h3>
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
        className={`rounded-lg border px-3 py-1.5 text-[12.5px] font-medium transition-colors duration-150 ${
          tone === "danger"
            ? "border-danger/40 text-danger hover:bg-danger-soft"
            : "border-brand/40 text-brand hover:bg-brand-soft"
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
        className="rounded-lg bg-danger px-3 py-1.5 text-[12.5px] font-semibold text-white transition-opacity hover:opacity-90 disabled:opacity-60"
      >
        {busy ? "Working…" : confirmLabel}
      </button>
      <button
        type="button"
        onClick={() => setArmed(false)}
        className="rounded-lg px-2 py-1.5 text-[12.5px] font-medium text-muted transition-colors hover:bg-panel-3 hover:text-fg"
      >
        Cancel
      </button>
    </div>
  );
}
