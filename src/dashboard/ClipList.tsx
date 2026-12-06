import { useEffect, useMemo, useRef } from "react";
import { useVirtualizer } from "@tanstack/react-virtual";
import {
  ArrowDownWideNarrow,
  Copy,
  Inbox,
  Loader2,
  Pin,
  PinOff,
  SearchX,
  ShieldAlert,
} from "lucide-react";
import { appDisplayName, collectionLabel, relativeTime } from "../lib/format";
import { useAppStore } from "../lib/store";
import type { ClipItem } from "../lib/types";
import { ClipIcon } from "../components/ClipIcon";

type Row =
  | { kind: "header"; key: string; label: string; count: number }
  | { kind: "clip"; key: string; clip: ClipItem };

export function ClipList() {
  const clips = useAppStore((state) => state.clips);
  const collection = useAppStore((state) => state.collection);
  const query = useAppStore((state) => state.query);
  const sourceApp = useAppStore((state) => state.sourceApp);
  const tag = useAppStore((state) => state.tag);
  const selectedId = useAppStore((state) => state.selectedId);
  const loadingList = useAppStore((state) => state.loadingList);
  const loadingMore = useAppStore((state) => state.loadingMore);
  const hasMore = useAppStore((state) => state.hasMore);
  const select = useAppStore((state) => state.select);
  const copy = useAppStore((state) => state.copy);
  const togglePin = useAppStore((state) => state.togglePin);
  const loadMore = useAppStore((state) => state.loadMore);
  const clearFilters = useAppStore((state) => state.clearFilters);
  const openSettings = useAppStore((state) => state.openSettings);
  const settings = useAppStore((state) => state.settings);

  const rows = useMemo(() => buildRows(clips, collection, query, sourceApp, tag), [
    clips,
    collection,
    query,
    sourceApp,
    tag,
  ]);

  const scrollRef = useRef<HTMLDivElement>(null);
  const virtualizer = useVirtualizer({
    count: rows.length,
    getScrollElement: () => scrollRef.current,
    estimateSize: (index) => (rows[index]?.kind === "header" ? 34 : 98),
    overscan: 8,
    getItemKey: (index) => rows[index]?.key ?? index,
  });

  const selectedIndex = useMemo(
    () => rows.findIndex((row) => row.kind === "clip" && row.clip.id === selectedId),
    [rows, selectedId],
  );

  useEffect(() => {
    if (selectedIndex >= 0) {
      virtualizer.scrollToIndex(selectedIndex, { align: "auto" });
    }
    // Only react to selection changes, not every list re-measure.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedId]);

  const moveSelection = (direction: 1 | -1) => {
    if (rows.length === 0) return;
    const clipIndexes = rows
      .map((row, index) => (row.kind === "clip" ? index : -1))
      .filter((index) => index >= 0);
    if (clipIndexes.length === 0) return;
    const current = selectedIndex >= 0 ? selectedIndex : clipIndexes[0];
    const position = clipIndexes.indexOf(current);
    const nextPosition = Math.min(
      clipIndexes.length - 1,
      Math.max(0, position + direction),
    );
    const nextIndex = clipIndexes[nextPosition];
    const row = rows[nextIndex];
    if (row.kind === "clip") {
      void select(row.clip.id);
      virtualizer.scrollToIndex(nextIndex, { align: "auto" });
    }
  };

  const activeFilter =
    collection !== "all" || Boolean(query) || Boolean(sourceApp) || Boolean(tag);

  const emptyTitle = activeFilter ? "No matching clips" : "Your clipboard is empty";
  const emptyBody = activeFilter
    ? "Try a different search term, or clear the active filters."
    : settings?.capturePaused
      ? "Capture is paused. Resume it in the header, then copy something."
      : "Copy text, an image or a group of files anywhere in Windows. ClipCatch will catch it here.";

  return (
    <div className="flex min-h-0 flex-1 flex-col bg-panel-2">
      <ListHeader
        activeFilter={activeFilter}
        total={clips.length}
        onClear={clearFilters}
      />

      {loadingList && clips.length === 0 ? (
        <div className="space-y-2 px-3 pb-4">
          {[0, 1, 2, 3, 4].map((index) => (
            <div
              key={index}
              className="h-[90px] animate-pulse rounded-xl border border-line bg-panel"
              style={{ animationDelay: `${index * 60}ms` }}
            />
          ))}
        </div>
      ) : rows.length === 0 ? (
        <div className="flex flex-1 flex-col items-center justify-center px-8 pb-16 text-center">
          <div className="relative mb-4 grid size-14 place-items-center rounded-2xl border border-line bg-panel">
            {activeFilter ? (
              <SearchX size={24} className="text-subtle" strokeWidth={1.6} />
            ) : settings?.capturePaused ? (
              <ShieldAlert size={24} className="text-amber" strokeWidth={1.6} />
            ) : (
              <Inbox size={24} className="text-subtle" strokeWidth={1.6} />
            )}
            <span className="absolute -right-1 -top-1 size-2.5 rounded-full bg-brand-strong ring-4 ring-panel-2" />
          </div>
          <h2 className="text-[15px] font-semibold">{emptyTitle}</h2>
          <p className="mt-1.5 max-w-[300px] text-[12.5px] leading-relaxed text-muted">
            {emptyBody}
          </p>
          <div className="mt-4 flex items-center gap-2">
            {activeFilter ? (
              <button
                type="button"
                onClick={clearFilters}
                className="rounded-lg bg-brand-strong px-3 py-1.5 text-[12px] font-semibold text-[#04211e] transition-opacity hover:opacity-90"
              >
                Clear filters
              </button>
            ) : settings?.capturePaused ? (
              <button
                type="button"
                onClick={() => useAppStore.getState().togglePause()}
                className="rounded-lg bg-brand-strong px-3 py-1.5 text-[12px] font-semibold text-[#04211e] transition-opacity hover:opacity-90"
              >
                Resume capture
              </button>
            ) : (
              <button
                type="button"
                onClick={() => openSettings("privacy")}
                className="rounded-lg border border-line px-3 py-1.5 text-[12px] font-medium text-muted transition-colors hover:border-line-strong hover:text-fg"
              >
                Review privacy settings
              </button>
            )}
          </div>
        </div>
      ) : (
        <div
          ref={scrollRef}
          className="scrollarea relative flex-1 overflow-y-auto px-3 pb-4 outline-none"
          tabIndex={0}
          role="listbox"
          aria-label="Clip history"
          aria-activedescendant={selectedId ? `clip-row-${selectedId}` : undefined}
          onKeyDown={(event) => {
            if (event.key === "ArrowDown") {
              event.preventDefault();
              moveSelection(1);
            } else if (event.key === "ArrowUp") {
              event.preventDefault();
              moveSelection(-1);
            } else if (event.key === "Enter" && selectedId != null) {
              event.preventDefault();
              void copy(selectedId);
            } else if (event.key === "Escape" && activeFilter) {
              event.preventDefault();
              clearFilters();
            }
          }}
          onScroll={(event) => {
            if (!hasMore || loadingMore) return;
            const element = event.currentTarget;
            if (
              element.scrollHeight - element.scrollTop - element.clientHeight <
              420
            ) {
              void loadMore();
            }
          }}
        >
          <div
            className="relative w-full"
            style={{ height: `${virtualizer.getTotalSize()}px` }}
          >
            {virtualizer.getVirtualItems().map((virtualRow) => {
              const row = rows[virtualRow.index];
              return (
                <div
                  key={row.key}
                  data-index={virtualRow.index}
                  ref={virtualizer.measureElement}
                  className="absolute left-0 top-0 w-full"
                  style={{ transform: `translateY(${virtualRow.start}px)` }}
                >
                  {row.kind === "header" ? (
                    <div className="flex h-[34px] items-end gap-2 pb-1.5 pl-0.5">
                      <span className="text-[10.5px] font-semibold uppercase tracking-[0.14em] text-subtle">
                        {row.label}
                      </span>
                      <span className="font-mono text-[10px] tabular-nums text-subtle/70">
                        {row.count}
                      </span>
                    </div>
                  ) : (
                    <ClipCard
                      clip={row.clip}
                      selected={row.clip.id === selectedId}
                      onSelect={() => void select(row.clip.id)}
                      onCopy={() => void copy(row.clip.id)}
                      onPin={() => void togglePin(row.clip.id)}
                    />
                  )}
                </div>
              );
            })}
          </div>
          {loadingMore ? (
            <div className="flex items-center justify-center py-4 text-muted">
              <Loader2 size={15} className="animate-spin" />
            </div>
          ) : null}
        </div>
      )}
    </div>
  );
}

function ListHeader({
  activeFilter,
  total,
  onClear,
}: {
  activeFilter: boolean;
  total: number;
  onClear: () => void;
}) {
  const collection = useAppStore((state) => state.collection);
  const query = useAppStore((state) => state.query);
  const sourceApp = useAppStore((state) => state.sourceApp);
  const tag = useAppStore((state) => state.tag);

  const title = query
    ? `Results for “${query}”`
    : sourceApp
      ? appDisplayName(sourceApp)
      : tag
        ? `#${tag}`
        : collectionLabel(collection);

  const subtitle = query
    ? `${total} matching clip${total === 1 ? "" : "s"}`
    : `${total} clip${total === 1 ? "" : "s"}`;

  return (
    <div className="flex h-[48px] shrink-0 items-center gap-3 px-3">
      <div className="min-w-0 flex-1">
        <div className="flex items-baseline gap-2">
          <h1 className="truncate text-[13.5px] font-semibold tracking-[-0.01em]">{title}</h1>
          <span className="shrink-0 font-mono text-[10px] text-subtle">{subtitle}</span>
        </div>
      </div>
      {activeFilter ? (
        <button
          type="button"
          onClick={onClear}
          className="rounded-md border border-line bg-panel px-2 py-1 text-[10.5px] font-medium text-muted transition-colors hover:border-line-strong hover:text-fg"
        >
          Clear
        </button>
      ) : null}
      <span className="flex items-center gap-1.5 rounded-md border border-line bg-panel px-2 py-1 text-[10px] font-medium text-subtle">
        <ArrowDownWideNarrow size={11} strokeWidth={2} />
        Newest first
      </span>
    </div>
  );
}

function ClipCard({
  clip,
  selected,
  onSelect,
  onCopy,
  onPin,
}: {
  clip: ClipItem;
  selected: boolean;
  onSelect: () => void;
  onCopy: () => void;
  onPin: () => void;
}) {
  return (
    <div
      id={`clip-row-${clip.id}`}
      role="option"
      aria-selected={selected}
      tabIndex={-1}
      onClick={onSelect}
      onDoubleClick={(event) => {
        event.preventDefault();
        onCopy();
      }}
      className={`group relative mb-1.5 flex cursor-default gap-3 rounded-xl border px-3 py-2.5 transition-colors duration-100 ${
        selected
          ? "border-brand/50 bg-brand-soft"
          : "border-line bg-panel hover:border-line-strong hover:bg-panel"
      }`}
    >
      {selected ? (
        <span className="absolute bottom-2.5 left-0 top-2.5 w-[2.5px] rounded-r-full bg-brand" />
      ) : null}

      {clip.contentType === "image" && clip.thumbDataUrl ? (
        <img
          src={clip.thumbDataUrl}
          alt=""
          className="size-10 shrink-0 rounded-[9px] border border-line object-cover"
          draggable={false}
        />
      ) : (
        <ClipIcon clip={clip} size={40} />
      )}

      <div className="min-w-0 flex-1">
        <div className="flex min-w-0 items-center gap-1.5 pr-14">
          <p className="truncate text-[12.5px] font-semibold leading-[18px] text-fg">
            {clip.title}
          </p>
          {clip.titleSource === "ai" ? (
            <span className="shrink-0 rounded bg-brand-soft px-1 py-px font-mono text-[8.5px] font-semibold uppercase tracking-[0.08em] text-brand">
              AI
            </span>
          ) : clip.titleSource === "user" ? (
            <span className="shrink-0 rounded bg-panel-3 px-1 py-px font-mono text-[8.5px] font-semibold uppercase tracking-[0.08em] text-subtle">
              Edited
            </span>
          ) : null}
          {clip.isSecret ? (
            <span
              className="flex shrink-0 items-center gap-1 rounded bg-rose-500/10 px-1.5 py-px text-[9.5px] font-medium text-rose-400"
              title="Secret content is masked"
            >
              <ShieldAlert size={10} />
              Secret
            </span>
          ) : null}
        </div>

        <p className="mt-0.5 line-clamp-2 min-h-[30px] pr-6 text-[11.5px] leading-[15px] text-muted">
          {clip.isSecret
            ? "Credential detected — preview hidden by the Secret Firewall."
            : clip.preview || "Image clip"}
        </p>

        <div className="mt-1 flex min-w-0 items-center gap-1.5 text-[10.5px] text-subtle">
          <span className="max-w-[120px] truncate">{appDisplayName(clip.sourceApp)}</span>
          <span className="text-line-strong">·</span>
          <span className="shrink-0">{relativeTime(clip.lastCopiedAt)}</span>
          {clip.tags.length > 0 ? (
            <>
              <span className="text-line-strong">·</span>
              <span className="min-w-0 truncate font-mono text-[9.5px]">
                {clip.tags
                  .slice(0, 2)
                  .map((entry) => `#${entry}`)
                  .join(" ")}
              </span>
            </>
          ) : null}
          {clip.copyCount > 1 ? (
            <span className="ml-auto flex shrink-0 items-center gap-0.5 font-mono text-[9.5px] text-subtle/80">
              <Copy size={9} />
              {clip.copyCount}
            </span>
          ) : null}
        </div>
      </div>

      <div
        className={`absolute right-2 top-2 flex items-center gap-0.5 transition-opacity ${
          selected ? "opacity-100" : "opacity-0 group-hover:opacity-100 group-focus-within:opacity-100"
        }`}
      >
        <button
          type="button"
          onClick={(event) => {
            event.stopPropagation();
            onPin();
          }}
          className={`grid size-6 place-items-center rounded-md transition-colors ${
            clip.isPinned
              ? "text-accent hover:bg-accent-soft"
              : "text-subtle hover:bg-panel-3 hover:text-fg"
          }`}
          aria-label={clip.isPinned ? "Unpin clip" : "Pin clip"}
          title={clip.isPinned ? "Unpin" : "Pin"}
        >
          {clip.isPinned ? <Pin size={12} fill="currentColor" /> : <PinOff size={12} />}
        </button>
        <button
          type="button"
          onClick={(event) => {
            event.stopPropagation();
            onCopy();
          }}
          className="grid size-6 place-items-center rounded-md text-subtle transition-colors hover:bg-panel-3 hover:text-fg"
          aria-label="Copy clip"
          title="Copy (Enter)"
        >
          <Copy size={12} />
        </button>
      </div>
    </div>
  );
}

function buildRows(
  clips: ClipItem[],
  collection: string,
  query: string,
  sourceApp: string | null,
  tag: string | null,
): Row[] {
  const grouped = collection === "all" && !query && !sourceApp && !tag;
  if (!grouped) {
    return clips.map((clip) => ({ kind: "clip", key: `clip-${clip.id}`, clip }));
  }

  const pinned = clips.filter((clip) => clip.isPinned);
  const recent = clips.filter((clip) => !clip.isPinned);
  const rows: Row[] = [];
  if (pinned.length > 0) {
    rows.push({
      kind: "header",
      key: "header-pinned",
      label: "Pinned",
      count: pinned.length,
    });
    rows.push(
      ...pinned.map((clip) => ({ kind: "clip" as const, key: `clip-${clip.id}`, clip })),
    );
  }
  if (recent.length > 0) {
    rows.push({
      kind: "header",
      key: "header-recent",
      label: pinned.length > 0 ? "Recent" : "All clips",
      count: recent.length,
    });
    rows.push(
      ...recent.map((clip) => ({ kind: "clip" as const, key: `clip-${clip.id}`, clip })),
    );
  }
  return rows;
}
