import {
  CalendarDays,
  Code2,
  FolderOpen,
  HardDrive,
  Image,
  Inbox,
  Link2,
  Pin,
  ShieldAlert,
  type LucideIcon,
} from "lucide-react";
import * as api from "../lib/api";
import { appDisplayName } from "../lib/format";
import { useAppStore } from "../lib/store";
import type { Collection } from "../lib/types";

const library: Array<{
  key: Collection;
  label: string;
  icon: LucideIcon;
  countKey: "total" | "pinned" | "today" | "secrets";
}> = [
  { key: "all", label: "All clips", icon: Inbox, countKey: "total" },
  { key: "pinned", label: "Pinned", icon: Pin, countKey: "pinned" },
  { key: "today", label: "Today", icon: CalendarDays, countKey: "today" },
  { key: "secrets", label: "Secrets", icon: ShieldAlert, countKey: "secrets" },
];

const content: Array<{ key: Collection; label: string; icon: LucideIcon }> = [
  { key: "code", label: "Code", icon: Code2 },
  { key: "links", label: "Links", icon: Link2 },
  { key: "images", label: "Images", icon: Image },
  { key: "files", label: "Files", icon: FolderOpen },
];

export function Sidebar() {
  const collection = useAppStore((state) => state.collection);
  const sourceApp = useAppStore((state) => state.sourceApp);
  const tag = useAppStore((state) => state.tag);
  const facets = useAppStore((state) => state.facets);
  const settings = useAppStore((state) => state.settings);
  const setCollection = useAppStore((state) => state.setCollection);
  const setSourceApp = useAppStore((state) => state.setSourceApp);
  const setTag = useAppStore((state) => state.setTag);
  const toast = useAppStore((state) => state.toast);

  const counts = {
    total: facets?.total ?? 0,
    pinned: facets?.pinned ?? 0,
    today: facets?.today ?? 0,
    secrets: facets?.secrets ?? 0,
  };

  const sourceApps = (facets?.sourceApps ?? []).slice(0, 12);
  const tags = (facets?.tags ?? []).slice(0, 6);

  const openFolder = async () => {
    try {
      await api.openStorageFolder();
    } catch (error) {
      toast("error", "Could not open storage", api.errorMessage(error));
    }
  };

  return (
    <aside className="flex w-[218px] shrink-0 flex-col bg-panel">
      <nav className="scrollarea flex-1 overflow-y-auto px-2.5 py-3" aria-label="Clip filters">
        <p className="px-2 pb-1.5 text-[10px] font-semibold uppercase tracking-[0.14em] text-subtle">
          Library
        </p>
        <ul className="space-y-0.5">
          {library.map((entry) => {
            const active = collection === entry.key && !sourceApp && !tag;
            const Icon = entry.icon;
            return (
              <li key={entry.key}>
                <button
                  type="button"
                  onClick={() => setCollection(entry.key)}
                  className={`flex h-[31px] w-full items-center gap-2.5 rounded-md border-l-2 px-2 text-[12.5px] transition-colors duration-100 ${
                    active
                      ? "border-brand bg-brand-soft font-medium text-brand"
                      : "border-transparent text-muted hover:bg-panel-2 hover:text-fg"
                  }`}
                  aria-current={active ? "page" : undefined}
                >
                  <Icon size={14.5} strokeWidth={1.9} />
                  <span className="flex-1 text-left">{entry.label}</span>
                  <span
                    className={`font-mono text-[10.5px] tabular-nums ${
                      active ? "text-brand/80" : "text-subtle"
                    }`}
                  >
                    {counts[entry.countKey]}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>

        <div className="mx-2 my-3 border-t border-line" />
        <p className="px-2 pb-1.5 text-[10px] font-semibold uppercase tracking-[0.14em] text-subtle">
          Content
        </p>
        <ul className="space-y-0.5">
          {content.map((entry) => {
            const active = collection === entry.key && !sourceApp && !tag;
            const Icon = entry.icon;
            return (
              <li key={entry.key}>
                <button
                  type="button"
                  onClick={() => setCollection(entry.key)}
                  className={`flex h-[31px] w-full items-center gap-2.5 rounded-md border-l-2 px-2 text-[12.5px] transition-colors duration-100 ${
                    active
                      ? "border-brand bg-brand-soft font-medium text-brand"
                      : "border-transparent text-muted hover:bg-panel-2 hover:text-fg"
                  }`}
                  aria-current={active ? "page" : undefined}
                >
                  <Icon size={14.5} strokeWidth={1.9} />
                  <span className="flex-1 text-left">{entry.label}</span>
                </button>
              </li>
            );
          })}
        </ul>

        {sourceApps.length > 0 ? (
          <>
            <div className="mx-2 my-3 border-t border-line" />
            <p className="px-2 pb-1.5 text-[10px] font-semibold uppercase tracking-[0.14em] text-subtle">
              Sources
            </p>
            <ul className="space-y-0.5">
              {sourceApps.map((source) => {
                const active = sourceApp === source.name;
                return (
                  <li key={source.name}>
                    <button
                      type="button"
                      onClick={() => setSourceApp(active ? null : source.name)}
                      className={`flex h-[30px] w-full items-center gap-2 rounded-md border-l-2 px-2 text-[12px] transition-colors duration-100 ${
                        active
                          ? "border-brand bg-brand-soft font-medium text-brand"
                          : "border-transparent text-muted hover:bg-panel-2 hover:text-fg"
                      }`}
                      aria-pressed={active}
                    >
                      <span
                        className={`grid size-[18px] shrink-0 place-items-center rounded bg-panel-3 font-mono text-[9px] font-semibold uppercase ${
                          active ? "text-brand" : "text-subtle"
                        }`}
                        aria-hidden="true"
                      >
                        {appDisplayName(source.name).slice(0, 1)}
                      </span>
                      <span className="min-w-0 flex-1 truncate text-left">
                        {appDisplayName(source.name)}
                      </span>
                      <span className="font-mono text-[10.5px] tabular-nums text-subtle">
                        {source.count}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </>
        ) : null}

        {tags.length > 0 ? (
          <>
            <div className="mx-2 my-3 border-t border-line" />
            <p className="px-2 pb-1.5 text-[10px] font-semibold uppercase tracking-[0.14em] text-subtle">
              Tags
            </p>
            <div className="flex flex-wrap gap-1 px-2 pb-1">
              {tags.map((entry) => {
                const active = tag === entry.name;
                return (
                  <button
                    key={entry.name}
                    type="button"
                    onClick={() => setTag(active ? null : entry.name)}
                    className={`rounded-full border px-2 py-0.5 text-[10.5px] transition-colors ${
                      active
                        ? "border-brand/50 bg-brand-soft text-brand"
                        : "border-line text-muted hover:border-line-strong hover:text-fg"
                    }`}
                  >
                    {entry.name}
                    <span className="ml-1 font-mono text-[9px] text-subtle">{entry.count}</span>
                  </button>
                );
              })}
            </div>
          </>
        ) : null}
      </nav>

      <div className="border-t border-line p-2.5">
        <button
          type="button"
          onClick={openFolder}
          className="group flex w-full items-center gap-2.5 rounded-lg border border-line bg-panel-2 px-2.5 py-2 text-left transition-colors hover:border-line-strong"
          title="Open storage folder"
        >
          <span className="grid size-8 shrink-0 place-items-center rounded-md bg-panel-3 text-muted">
            <HardDrive size={15} strokeWidth={1.8} />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-[10px] font-semibold uppercase tracking-[0.12em] text-subtle">
              Local storage
            </span>
            <span className="block truncate font-mono text-[10.5px] text-muted">
              {settings?.storageRoot ?? "…"}
            </span>
          </span>
        </button>
      </div>
    </aside>
  );
}
