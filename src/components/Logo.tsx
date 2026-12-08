import { Clipboard } from "lucide-react";

export function Logo({ size = 32, ring = false }: { size?: number; ring?: boolean }) {
  return (
    <span
      className={`inline-grid shrink-0 place-items-center rounded-md bg-brand-strong text-on-brand ${
        ring ? "ring-2 ring-panel" : ""
      }`}
      style={{ width: size, height: size }}
      aria-hidden="true"
    >
      <Clipboard size={Math.round(size * 0.54)} strokeWidth={2} />
    </span>
  );
}
