import { ShieldCheck } from "lucide-react";
import { compactCount, parseShortcutParts } from "../lib/format";
import { useAppStore } from "../lib/store";

export function StatusBar() {
  const facets = useAppStore((state) => state.facets);
  const paused = useAppStore((state) => state.paused);
  const settings = useAppStore((state) => state.settings);

  return (
    <footer className="flex h-[26px] shrink-0 items-center gap-2.5 border-t border-line bg-panel px-3 text-[10.5px] text-subtle">
      <span className="flex items-center gap-1.5">
        <span
          className={`size-1.5 rounded-full ${
            paused ? "bg-amber" : "bg-emerald-500"
          }`}
          aria-hidden="true"
        />
        {paused ? "Capture paused" : "Watching clipboard"}
      </span>
      <span className="text-line-strong">·</span>
      <span className="tabular-nums">
        {compactCount(facets?.total ?? 0)} clips · {facets?.pinned ?? 0} pinned ·{" "}
        {facets?.secrets ?? 0} secrets
      </span>
      <span className="ml-auto hidden items-center gap-1.5 lg:flex">
        <ShieldCheck size={10} className="text-subtle" />
        Stored only on this device
      </span>
      <span className="hidden text-line-strong xl:inline">·</span>
      <span className="hidden xl:inline">
        {parseShortcutParts(settings?.overlayShortcut ?? "Alt+V").join("+")} quick access
      </span>
      <span className="text-line-strong">·</span>
      <span className="tabular-nums">v{settings?.version ?? "0.1.1"}</span>
    </footer>
  );
}
