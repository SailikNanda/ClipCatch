import { Clipboard } from "lucide-react";

export function Logo({ size = 32, ring = false }: { size?: number; ring?: boolean }) {
  return (
    <span
      className={`relative inline-grid shrink-0 place-items-center rounded-[9px] bg-brand-strong text-[#04211e] ${
        ring ? "ring-2 ring-panel" : ""
      }`}
      style={{ width: size, height: size }}
      aria-hidden="true"
    >
      <Clipboard size={Math.round(size * 0.56)} strokeWidth={2.4} />
      <span
        className="absolute -right-0.5 -top-0.5 rounded-full bg-accent ring-2 ring-panel"
        style={{ width: Math.max(7, size * 0.24), height: Math.max(7, size * 0.24) }}
      />
    </span>
  );
}
