import {
  ArrowDownToLine,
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

function SectionLabel({ children }: { children: string }) {
  return (
    <p className="px-2 pb-1.5 pt-1 text-[10.5px] font-medium text-subtle">{children}</p>
  );
}

export function Sidebar() {
  const collection = useAppStore((state) => state.collection);
  const sourceApp = useAppStore((state) => state.sourceApp);
  const tag = useAppStore((state) => state.tag);
  const facets = useAppStore((state) => state.facets);
  const settings = useAppStore((state) => state.settings);
  const setCollection = useAppStore((state) => state.setCollection);
  const setSourceApp = useAppStore((state) => state.setSourceApp);
  const setTag = useAppStore((state) => state.setTag);
  const updateInfo = useAppStore((state) => state.updateInfo);
  const openSettings = useAppStore((state) => state.openSettings);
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
    <aside className="flex w-[216px] shrink-0 flex-col border-r border-line bg-panel">
      <nav className="scrollarea flex-1 overflow-y-auto px-2 py-2.5" aria-label="Clip filters">
        <SectionLabel>Library</SectionLabel>
        <ul className="space-y-px">
          {library.map((entry) => {
            const active = collection === entry.key && !sourceApp && !tag;
            const Icon = entry.icon;
            return (
              <li key={entry.key}>
                <button
                  type="button"
                  onClick={() => setCollection(entry.key)}
                  className={`flex h-[30px] w-full items-center gap-2.5 rounded-md px-2 text-[12px] transition-colors duration-100 ${
                    active
                      ? "bg-panel-3 font-medium text-fg"
                      : "text-muted hover:bg-panel-2 hover:text-fg"
                  }`}
                  aria-current={active ? "page" : undefined}
                >
                  <Icon size={14} strokeWidth={1.8} className={active ? "text-fg" : "text-subtle"} />
                  <span className="flex-1 text-left">{entry.label}</span>
                  <span className="text-[10.5px] tabular-nums text-subtle">
                    {counts[entry.countKey]}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>

        <div className="mx-2 my-2.5 border-t border-line" />
        <SectionLabel>Content</SectionLabel>
        <ul className="space-y-px">
          {content.map((entry) => {
            const active = collection === entry.key && !sourceApp && !tag;
            const Icon = entry.icon;
            return (
              <li key={entry.key}>
                <button
                  type="button"
                  onClick={() => setCollection(entry.key)}
                  className={`flex h-[30px] w-full items-center gap-2.5 rounded-md px-2 text-[12px] transition-colors duration-100 ${
                    active
                      ? "bg-panel-3 font-medium text-fg"
                      : "text-muted hover:bg-panel-2 hover:text-fg"
                  }`}
                  aria-current={active ? "page" : undefined}
                >
                  <Icon size={14} strokeWidth={1.8} className={active ? "text-fg" : "text-subtle"} />
                  <span className="flex-1 text-left">{entry.label}</span>
                </button>
              </li>
            );
          })}
        </ul>

        {sourceApps.length > 0 ? (
          <>
            <div className="mx-2 my-2.5 border-t border-line" />
            <SectionLabel>Sources</SectionLabel>
            <ul className="space-y-px">
              {sourceApps.map((source) => {
                const active = sourceApp === source.name;
                return (
                  <li key={source.name}>
                    <button
                      type="button"
                      onClick={() => setSourceApp(active ? null : source.name)}
                      className={`flex h-[29px] w-full items-center gap-2 rounded-md px-2 text-[11.5px] transition-colors duration-100 ${
                        active
                          ? "bg-panel-3 font-medium text-fg"
                          : "text-muted hover:bg-panel-2 hover:text-fg"
                      }`}
                      aria-pressed={active}
                    >
                      <span
                        className={`grid size-[17px] shrink-0 place-items-center rounded border border-line bg-panel-2 text-[9px] font-medium ${
                          active ? "text-fg" : "text-subtle"
                        }`}
                        aria-hidden="true"
                      >
                        {appDisplayName(source.name).slice(0, 1)}
                      </span>
                      <span className="min-w-0 flex-1 truncate text-left">
                        {appDisplayName(source.name)}
                      </span>
                      <span className="text-[10px] tabular-nums text-subtle">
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
            <div className="mx-2 my-2.5 border-t border-line" />
            <SectionLabel>Tags</SectionLabel>
            <div className="flex flex-wrap gap-1 px-2 pb-1">
              {tags.map((entry) => {
                const active = tag === entry.name;
                return (
                  <button
                    key={entry.name}
                    type="button"
                    onClick={() => setTag(active ? null : entry.name)}
                    className={`rounded border px-1.5 py-0.5 text-[10.5px] transition-colors ${
                      active
                        ? "border-line-strong bg-panel-3 text-fg"
                        : "border-line text-muted hover:border-line-strong hover:text-fg"
                    }`}
                  >
                    {entry.name}
                    <span className="ml-1 tabular-nums text-subtle">{entry.count}</span>
                  </button>
                );
              })}
            </div>
          </>
        ) : null}
      </nav>

      <div className="space-y-2 border-t border-line p-2.5">
        {updateInfo ? (
          <button
            type="button"
            onClick={() => openSettings("about")}
            className="group flex w-full items-center gap-2.5 rounded-md border border-line bg-panel px-2.5 py-2 text-left transition-colors hover:border-line-strong hover:bg-panel-2"
            title={`Install ClipCatch ${updateInfo.version}`}
          >
            <span className="grid size-7 shrink-0 place-items-center rounded border border-line bg-panel-2 text-brand">
              <ArrowDownToLine size={14} strokeWidth={1.8} />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-[11px] font-medium text-fg">Update available</span>
              <span className="block truncate text-[10px] text-subtle">
                v{updateInfo.version} · Install now
              </span>
            </span>
            <span className="size-1.5 shrink-0 rounded-full bg-brand" aria-hidden="true" />
          </button>
        ) : null}
        <button
          type="button"
          onClick={openFolder}
          className="group flex w-full items-center gap-2.5 rounded-md border border-line bg-panel-2 px-2.5 py-2 text-left transition-colors hover:border-line-strong hover:bg-panel"
          title={settings?.storageRoot ? `Open ${settings.storageRoot}` : "Open storage folder"}
        >
          <span className="grid size-7 shrink-0 place-items-center rounded border border-line bg-panel text-muted">
            <HardDrive size={14} strokeWidth={1.8} />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-[11px] font-medium text-muted">Local storage</span>
            <span className="block text-[10px] text-subtle">Open folder</span>
          </span>
          <FolderOpen
            size={13}
            strokeWidth={1.8}
            className="shrink-0 text-subtle transition-colors group-hover:text-fg"
          />
        </button>
      </div>
    </aside>
  );
}
