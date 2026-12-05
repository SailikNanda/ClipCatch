import { useEffect, useMemo, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from "react";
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
import type { ClipItem } from "../lib/types";

type OverlayFilter = "all" | "pinned" | "secrets" | "images";

let started = false;

const filters: Array<{ key: OverlayFilter; label: string }> = [
  { key: "all", label: "All" },
  { key: "pinned", label: "Pinned" },
  { key: "secrets", label: "Secrets" },
  { key: "images", label: "Images" },
];

export function Overlay() {
  const bootstrap = useAppStore((state) => state.bootstrap);
  const clips = useAppStore((state) => state.clips);
  const facets = useAppStore((state) => state.facets);
  const loadingList = useAppStore((state) => state.loadingList);
  const query = useAppStore((state) => state.query);
  const setQuery = useAppStore((state) => state.setQuery);
  const selectedId = useAppStore((state) => state.selectedId);
  const preselect = useAppStore((state) => state.preselect);
  const copy = useAppStore((state) => state.copy);
  const paste = useAppStore((state) => state.paste);
  const overlayPulse = useAppStore((state) => state.overlayPulse);
  const toast = useAppStore((state) => state.toast);
  const [filter, setFilter] = useState<OverlayFilter>("all");
  const [searchValue, setSearchValue] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (started) return;
    started = true;
    document.body.classList.add("overlay-body");
    document.documentElement.dataset.theme = "dark";
    void bootstrap({ pageSize: 40, loadDetail: false });
  }, [bootstrap]);

  useEffect(() => {
    if (query === "") setSearchValue("");
  }, [query]);

  useEffect(() => {
    if (searchValue === query) return;
    const timer = window.setTimeout(() => setQuery(searchValue), 140);
    return () => window.clearTimeout(timer);
  }, [searchValue, query, setQuery]);

  useEffect(() => {
    if (overlayPulse > 0) {
      setFilter("all");
      setSearchValue("");
    }
    const timer = window.setTimeout(() => {
      inputRef.current?.focus();
      inputRef.current?.select();
    }, 40);
    return () => window.clearTimeout(timer);
  }, [overlayPulse]);

  const filtered = useMemo(() => {
    return clips.filter((clip) => {
      if (filter === "pinned") return clip.isPinned;
      if (filter === "secrets") return clip.isSecret;
      if (filter === "images") return clip.contentType === "image";
      return true;
    });
  }, [clips, filter]);

  useEffect(() => {
    if (filtered.length === 0) return;
    if (selectedId == null || !filtered.some((clip) => clip.id === selectedId)) {
      preselect(filtered[0].id);
    }
  }, [filtered, selectedId, preselect]);

  useEffect(() => {
    if (selectedId == null) return;
    const node = listRef.current?.querySelector<HTMLElement>(
      `[data-overlay-id="${selectedId}"]`,
    );
    node?.scrollIntoView({ block: "nearest" });
  }, [selectedId]);

  const selected = filtered.find((clip) => clip.id === selectedId) ?? null;

  const move = (direction: 1 | -1) => {
    if (filtered.length === 0) return;
    const current = selected ? filtered.findIndex((clip) => clip.id === selected.id) : -1;
    const nextIndex = Math.min(
      filtered.length - 1,
      Math.max(0, (current < 0 ? 0 : current) + direction),
    );
    preselect(filtered[nextIndex].id);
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

  const onKeyDown = (event: ReactKeyboardEvent) => {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      move(1);
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      move(-1);
    } else if (event.key === "Enter") {
      event.preventDefault();
      if (event.shiftKey) {
        void copySelected(selected);
      } else {
        void pasteSelected(selected);
      }
    } else if (event.key === "Escape") {
      event.preventDefault();
      if (searchValue) {
        setSearchValue("");
        setQuery("");
      } else {
        void hide();
      }
    }
  };

  const counts: Record<OverlayFilter, number> = {
    all: facets?.total ?? clips.length,
    pinned: clips.filter((clip) => clip.isPinned).length,
    secrets: clips.filter((clip) => clip.isSecret).length,
    images: clips.filter((clip) => clip.contentType === "image").length,
  };

  return (
    <div className="overlay-shell flex h-full w-full flex-col p-2 text-fg">
      <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-[14px] border border-line-strong bg-panel">
        <div className="flex h-[54px] shrink-0 items-center gap-3 border-b border-line px-3.5">
          <Logo size={26} />
          <div className="flex min-w-0 flex-1 items-center gap-2.5">
            <Search size={16} className="shrink-0 text-subtle" />
            <input
              ref={inputRef}
              value={searchValue}
              onChange={(event) => setSearchValue(event.target.value)}
              onKeyDown={onKeyDown}
              placeholder="Search your vault…"
              spellCheck={false}
              autoComplete="off"
              aria-label="Search clips"
              className="h-full w-full bg-transparent text-[13.5px] outline-none placeholder:text-subtle focus-visible:outline-none"
            />
            {searchValue ? (
              <button
                type="button"
                onClick={() => {
                  setSearchValue("");
                  setQuery("");
                  inputRef.current?.focus();
                }}
                className="grid size-6 shrink-0 place-items-center rounded-md text-subtle hover:bg-panel-3 hover:text-fg"
                aria-label="Clear search"
              >
                <X size={13} />
              </button>
            ) : null}
          </div>
          <button
            type="button"
            onClick={() => void hide()}
            className="flex h-6 shrink-0 items-center rounded-md border border-line-strong px-1.5 font-mono text-[9px] font-medium uppercase tracking-[0.08em] text-subtle transition-colors hover:border-brand/50 hover:text-fg"
            aria-label="Close Quick Access"
          >
            Esc
          </button>
        </div>

        <div className="flex h-[34px] shrink-0 items-center gap-1.5 border-b border-line px-3">
          {filters.map((entry) => {
            const active = filter === entry.key;
            return (
              <button
                key={entry.key}
                type="button"
                onClick={() => setFilter(entry.key)}
                className={`flex h-[22px] items-center gap-1.5 rounded-md px-2 text-[10.5px] font-medium transition-colors ${
                  active
                    ? "bg-brand-soft text-brand"
                    : "text-muted hover:bg-panel-2 hover:text-fg"
                }`}
                aria-pressed={active}
              >
                {entry.label}
                <span
                  className={`font-mono text-[9px] tabular-nums ${
                    active ? "text-brand/70" : "text-subtle"
                  }`}
                >
                  {counts[entry.key]}
                </span>
              </button>
            );
          })}
          <span className="ml-auto font-mono text-[9px] text-subtle">
            {loadingList ? "Searching…" : `${filtered.length} shown`}
          </span>
        </div>

        <div
          ref={listRef}
          className="scrollarea min-h-0 flex-1 overflow-y-auto p-1.5"
          role="listbox"
          aria-label="Quick access clips"
          aria-activedescendant={selected ? `overlay-clip-${selected.id}` : undefined}
          tabIndex={-1}
          onKeyDown={onKeyDown}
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
          ) : filtered.length === 0 ? (
            <div className="flex h-full flex-col items-center justify-center pb-4 text-center">
              <div className="mb-3 grid size-12 place-items-center rounded-xl border border-line bg-panel-2">
                {query ? (
                  <Search size={20} className="text-subtle" strokeWidth={1.6} />
                ) : (
                  <Inbox size={20} className="text-subtle" strokeWidth={1.6} />
                )}
              </div>
              <p className="text-[12.5px] font-semibold">
                {query ? "No matching clips" : "Nothing here yet"}
              </p>
              <p className="mt-1 max-w-[260px] text-[11px] leading-relaxed text-muted">
                {query
                  ? "Try a shorter search, or switch back to All."
                  : "Copy something in Windows and it will appear in your vault."}
              </p>
              {filter !== "all" ? (
                <button
                  type="button"
                  onClick={() => setFilter("all")}
                  className="mt-3 rounded-md border border-line px-2.5 py-1 text-[10.5px] font-medium text-muted hover:border-line-strong hover:text-fg"
                >
                  Show all clips
                </button>
              ) : null}
            </div>
          ) : (
            filtered.map((clip) => (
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

        <div className="flex h-[34px] shrink-0 items-center gap-3 border-t border-line bg-panel-2 px-3 font-mono text-[9px] text-subtle">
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
            <ShieldCheck size={9} className="text-brand/80" />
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
          ? "border-brand/40 bg-brand-soft"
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
          <p className="truncate text-[12px] font-semibold leading-[16px]">{clip.title}</p>
          {clip.titleSource === "ai" ? (
            <Sparkles size={9} className="shrink-0 text-brand" aria-label="AI title" />
          ) : null}
          {clip.isSecret ? (
            <span className="flex shrink-0 items-center gap-0.5 rounded bg-rose-500/10 px-1 py-px text-[8.5px] font-medium text-rose-400">
              <ShieldAlert size={8} />
              Secret
            </span>
          ) : null}
          {clip.isPinned ? (
            <span className="ml-auto shrink-0 font-mono text-[8.5px] uppercase tracking-[0.06em] text-accent">
              Pinned
            </span>
          ) : null}
        </div>
        <p className="mt-px truncate text-[10.5px] leading-[14px] text-muted">
          {clip.isSecret
            ? "Credential content hidden by the Secret Firewall"
            : clip.preview || "Image clip"}
        </p>
      </div>
      <div className="flex shrink-0 flex-col items-end gap-0.5">
        <span className="max-w-[88px] truncate text-[9px] text-subtle">
          {appDisplayName(clip.sourceApp)}
        </span>
        <span className="flex items-center gap-1 font-mono text-[8.5px] text-subtle/80">
          {relativeTime(clip.lastCopiedAt)}
        </span>
      </div>
      {selected ? (
        <CornerDownLeft size={12} className="shrink-0 text-brand/70" aria-hidden="true" />
      ) : null}
    </div>
  );
}
