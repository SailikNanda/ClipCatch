import { useEffect, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from "react";
import {
  CornerDownLeft,
  Inbox,
  Search,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  X,
} from "lucide-react";
import { ClipIcon } from "../components/ClipIcon";
import { Logo } from "../components/Logo";
import { Toasts } from "../components/Toasts";
import * as api from "../lib/api";
import { appDisplayName, relativeTime } from "../lib/format";
import { useAppStore } from "../lib/store";
import type { ClipItem, Collection } from "../lib/types";

type OverlayFilter = "all" | "pinned" | "secrets" | "images";

let started = false;

const filters: Array<{ key: OverlayFilter; label: string }> = [
  { key: "all", label: "All" },
  { key: "pinned", label: "Pinned" },
  { key: "secrets", label: "Secrets" },
  { key: "images", label: "Images" },
];

const filterCollections: Record<OverlayFilter, Collection> = {
  all: "all",
  pinned: "pinned",
  secrets: "secrets",
  images: "images",
};

export function Overlay() {
  const bootstrap = useAppStore((state) => state.bootstrap);
  const clips = useAppStore((state) => state.clips);
  const facets = useAppStore((state) => state.facets);
  const loadingList = useAppStore((state) => state.loadingList);
  const query = useAppStore((state) => state.query);
  const collection = useAppStore((state) => state.collection);
  const setQuery = useAppStore((state) => state.setQuery);
  const waitForSearch = useAppStore((state) => state.waitForSearch);
  const setCollection = useAppStore((state) => state.setCollection);
  const selectedId = useAppStore((state) => state.selectedId);
  const preselect = useAppStore((state) => state.preselect);
  const copy = useAppStore((state) => state.copy);
  const paste = useAppStore((state) => state.paste);
  const overlayPulse = useAppStore((state) => state.overlayPulse);
  const toast = useAppStore((state) => state.toast);
  const [searchValue, setSearchValue] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (started) return;
    started = true;
    document.body.classList.add("overlay-body");
    void bootstrap({ pageSize: 40, loadDetail: false });
  }, [bootstrap]);

  useEffect(() => {
    if (query === "") setSearchValue("");
  }, [query]);

  useEffect(() => {
    if (searchValue === query) return;
    const timer = window.setTimeout(() => void setQuery(searchValue), 140);
    return () => window.clearTimeout(timer);
  }, [searchValue, query, setQuery]);

  useEffect(() => {
    if (overlayPulse > 0) {
      setSearchValue("");
    }
    const timer = window.setTimeout(() => {
      inputRef.current?.focus();
      inputRef.current?.select();
    }, 40);
    return () => window.clearTimeout(timer);
  }, [overlayPulse]);

  useEffect(() => {
    if (clips.length === 0) return;
    if (selectedId == null || !clips.some((clip) => clip.id === selectedId)) {
      preselect(clips[0].id);
    }
  }, [clips, selectedId, preselect]);

  useEffect(() => {
    if (selectedId == null) return;
    const node = listRef.current?.querySelector<HTMLElement>(
      `[data-overlay-id="${selectedId}"]`,
    );
    node?.scrollIntoView({ block: "nearest" });
  }, [selectedId]);

  const selected = clips.find((clip) => clip.id === selectedId) ?? null;
  const activeFilter = (Object.keys(filterCollections) as OverlayFilter[]).find(
    (key) => filterCollections[key] === collection,
  ) ?? "all";

  const move = (direction: 1 | -1) => {
    if (clips.length === 0) return;
    const current = selected ? clips.findIndex((clip) => clip.id === selected.id) : -1;
    const nextIndex = Math.min(
      clips.length - 1,
      Math.max(0, (current < 0 ? 0 : current) + direction),
    );
    preselect(clips[nextIndex].id);
  };

  const pasteSelected = async (clip: ClipItem | null) => {
    if (!clip) return;
    await paste(clip.id);
    try {
      await api.hideOverlay();
    } catch {
      // Browser preview has no window to hide.
    }
  };

  const copySelected = async (clip: ClipItem | null) => {
    if (!clip) return;
    await copy(clip.id, { quiet: true });
    toast("success", "Copied to clipboard", clip.title);
    try {
      await api.hideOverlay();
    } catch {
      // Browser preview has no window to hide.
    }
  };

  const hide = async () => {
    try {
      await api.hideOverlay();
    } catch (error) {
      toast("error", "Could not close Quick Access", api.errorMessage(error));
    }
  };

  const actOnLatest = async (copyOnly: boolean) => {
    // Enter may arrive before the search debounce has refreshed the list. Apply
    // the typed query now and wait for the request that produced the displayed
    // results, so a pending or failed search can never paste a stale clip.
    const desiredQuery = searchValue;
    if (desiredQuery !== useAppStore.getState().query) {
      await setQuery(desiredQuery);
    }
    if (!(await waitForSearch())) return;
    const latest = useAppStore.getState();
    if (desiredQuery !== latest.query || latest.loadingList) return;
    const clip = latest.clips.find((entry) => entry.id === latest.selectedId)
      ?? latest.clips[0]
      ?? null;
    if (copyOnly) {
      await copySelected(clip);
    } else {
      await pasteSelected(clip);
    }
  };

  const onKeyDown = (event: ReactKeyboardEvent) => {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      move(1);
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      move(-1);
    } else if (event.key === "Enter") {
      event.preventDefault();
      void actOnLatest(event.shiftKey);
    } else if (event.key === "Escape") {
      event.preventDefault();
      if (searchValue) {
        setSearchValue("");
        void setQuery("");
      } else {
        void hide();
      }
    }
  };

  const counts: Record<OverlayFilter, number> = {
    all: facets?.total ?? clips.length,
    pinned: facets?.pinned ?? 0,
    secrets: facets?.secrets ?? 0,
    images: facets?.images ?? 0,
  };

  return (
    <div className="overlay-shell flex h-full w-full flex-col p-2 text-fg">
      <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-xl border border-line-strong bg-panel shadow-[0_24px_70px_-24px_rgba(0,0,0,0.45)]">
        <div className="flex h-[54px] shrink-0 items-center gap-3 border-b border-line px-3.5">
          <Logo size={24} />
          <div className="group flex h-8 min-w-0 flex-1 items-center gap-2.5 rounded-md border border-transparent px-2 transition-colors focus-within:border-brand/40 focus-within:bg-panel-2">
            <Search
              size={15}
              className="shrink-0 text-subtle transition-colors group-focus-within:text-fg"
            />
            <input
              ref={inputRef}
              value={searchValue}
              onChange={(event) => setSearchValue(event.target.value)}
              onKeyDown={onKeyDown}
              placeholder="Search clips"
              spellCheck={false}
              autoComplete="off"
              role="combobox"
              aria-label="Search clips"
              aria-autocomplete="list"
              aria-expanded={true}
              aria-controls="overlay-listbox"
              aria-activedescendant={selected ? `overlay-clip-${selected.id}` : undefined}
              className="focus-field h-full w-full bg-transparent text-[13.5px] outline-none placeholder:text-subtle"
            />
            {searchValue ? (
              <button
                type="button"
                onClick={() => {
                  setSearchValue("");
                  void setQuery("");
                  inputRef.current?.focus();
                }}
                className="grid size-6 shrink-0 place-items-center rounded-md text-subtle hover:bg-panel-2 hover:text-fg"
                aria-label="Clear search"
              >
                <X size={13} />
              </button>
            ) : null}
          </div>
          <button
            type="button"
            onClick={() => void hide()}
            className="flex h-6 shrink-0 items-center rounded-md border border-line px-1.5 text-[10px] font-medium text-subtle transition-colors hover:border-line-strong hover:text-fg"
            aria-label="Close Quick Access"
          >
            Esc
          </button>
        </div>

        <div className="flex h-[36px] shrink-0 items-center gap-1 border-b border-line px-3">
          {filters.map((entry) => {
            const active = activeFilter === entry.key;
            return (
              <button
                key={entry.key}
                type="button"
                onClick={() => setCollection(filterCollections[entry.key])}
                className={`flex h-6 items-center gap-1.5 rounded-md px-2 text-[11.5px] transition-colors ${
                  active
                    ? "bg-panel-3 font-medium text-fg"
                    : "text-muted hover:bg-panel-2 hover:text-fg"
                }`}
                aria-pressed={active}
              >
                {entry.label}
                <span className="text-[10px] tabular-nums text-subtle">
                  {counts[entry.key]}
                </span>
              </button>
            );
          })}
          <span className="ml-auto text-[10.5px] text-subtle">
            {loadingList ? "Searching…" : `${clips.length} shown`}
          </span>
        </div>

        <div
          ref={listRef}
          id="overlay-listbox"
          className="scrollarea min-h-0 flex-1 overflow-y-auto p-1.5"
          role="listbox"
          aria-label="Quick access clips"
          tabIndex={-1}
        >
          {loadingList && clips.length === 0 ? (
            <div className="space-y-1 p-0.5">
              {[0, 1, 2, 3, 4].map((index) => (
                <div
                  key={index}
                  className="h-[52px] animate-pulse rounded-lg bg-panel-2"
                  style={{ animationDelay: `${index * 50}ms` }}
                />
              ))}
            </div>
          ) : clips.length === 0 ? (
            <div className="flex h-full flex-col items-center justify-center pb-4 text-center">
              <div className="mb-3 grid size-11 place-items-center rounded-lg border border-line bg-panel-2">
                {query ? (
                  <Search size={18} className="text-subtle" strokeWidth={1.6} />
                ) : (
                  <Inbox size={18} className="text-subtle" strokeWidth={1.6} />
                )}
              </div>
              <p className="text-[12.5px] font-medium">
                {query ? "No matching clips" : "Nothing here yet"}
              </p>
              <p className="mt-1 max-w-[260px] text-[11px] leading-relaxed text-muted">
                {query
                  ? "Try a shorter search, or switch back to All."
                  : "Copy something in Windows and it will appear here."}
              </p>
              {activeFilter !== "all" ? (
                <button
                  type="button"
                  onClick={() => setCollection("all")}
                  className="mt-3 rounded-md border border-line px-2.5 py-1 text-[11px] font-medium text-muted hover:border-line-strong hover:text-fg"
                >
                  Show all clips
                </button>
              ) : null}
            </div>
          ) : (
            clips.map((clip) => (
              <OverlayRow
                key={clip.id}
                clip={clip}
                selected={clip.id === selectedId}
                onSelect={() => preselect(clip.id)}
                onPaste={() => void pasteSelected(clip)}
              />
            ))
          )}
        </div>

        <div className="flex h-[34px] shrink-0 items-center gap-3 border-t border-line bg-panel-2 px-3 text-[10.5px] text-subtle">
          <span className="flex items-center gap-1">
            <kbd className="kbd">↑</kbd>
            <kbd className="kbd">↓</kbd>
            navigate
          </span>
          <span className="flex items-center gap-1">
            <kbd className="kbd">
              <CornerDownLeft size={9} />
            </kbd>
            paste
          </span>
          <span className="flex items-center gap-1">
            <kbd className="kbd">⇧</kbd>
            <kbd className="kbd">
              <CornerDownLeft size={9} />
            </kbd>
            copy
          </span>
          <span className="ml-auto flex items-center gap-1">
            <ShieldCheck size={10} className="text-subtle" />
            Local only
          </span>
        </div>
      </div>
      <Toasts />
    </div>
  );
}

function OverlayRow({
  clip,
  selected,
  onSelect,
  onPaste,
}: {
  clip: ClipItem;
  selected: boolean;
  onSelect: () => void;
  onPaste: () => void;
}) {
  return (
    <div
      id={`overlay-clip-${clip.id}`}
      data-overlay-id={clip.id}
      role="option"
      aria-selected={selected}
      tabIndex={-1}
      onClick={onSelect}
      onDoubleClick={onPaste}
      className={`group relative mb-0.5 flex cursor-default items-center gap-2.5 rounded-lg border px-2.5 py-[7px] transition-colors ${
        selected
          ? "border-line bg-panel-2"
          : "border-transparent hover:border-line hover:bg-panel-2"
      }`}
    >
      {clip.contentType === "image" && clip.thumbDataUrl ? (
        <img
          src={clip.thumbDataUrl}
          alt=""
          className="size-8 shrink-0 rounded-md border border-line object-cover"
          draggable={false}
        />
      ) : (
        <ClipIcon clip={clip} size={32} />
      )}
      <div className="min-w-0 flex-1">
        <div className="flex min-w-0 items-center gap-1.5">
          <p className="truncate text-[12px] font-medium leading-[16px]">{clip.title}</p>
          {clip.titleSource === "ai" ? (
            <Sparkles size={9} className="shrink-0 text-subtle" aria-label="AI title" />
          ) : null}
          {clip.isSecret ? (
            <span className="flex shrink-0 items-center gap-0.5 rounded border border-line px-1 py-px text-[9px] font-medium text-danger">
              <ShieldAlert size={8} />
              Secret
            </span>
          ) : null}
          {clip.isPinned ? (
            <span className="ml-auto shrink-0 text-[9px] font-medium text-subtle">
              Pinned
            </span>
          ) : null}
        </div>
        <p className="mt-px truncate text-[10.5px] leading-[14px] text-muted">
          {clip.isSecret
            ? "Credential content hidden"
            : clip.preview || "Image clip"}
        </p>
      </div>
      <div className="flex shrink-0 flex-col items-end gap-0.5">
        <span className="max-w-[88px] truncate text-[9.5px] text-subtle">
          {appDisplayName(clip.sourceApp)}
        </span>
        <span className="text-[9px] text-subtle/80">
          {relativeTime(clip.lastCopiedAt)}
        </span>
      </div>
      {selected ? (
        <CornerDownLeft size={12} className="shrink-0 text-subtle" aria-hidden="true" />
      ) : null}
    </div>
  );
}
