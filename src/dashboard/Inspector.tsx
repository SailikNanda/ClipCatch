import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import {
  Check,
  Copy,
  CornerDownLeft,
  FileText,
  Loader2,
  Pencil,
  Pin,
  PinOff,
  Plus,
  ShieldCheck,
  ShieldAlert,
  Sparkles,
  Trash2,
  X,
  Eye,
  EyeOff,
} from "lucide-react";
import { ClipIcon } from "../components/ClipIcon";
import {
  appDisplayName,
  basename,
  categoryLabel,
  exactTimestamp,
  fileNamesFromJson,
  relativeTime,
  secretTypeLabel,
  titleSourceLabel,
} from "../lib/format";
import { highlight } from "../lib/highlight";
import { maskSecret } from "../lib/secret";
import { useAppStore } from "../lib/store";
import type { ClipDetail } from "../lib/types";

export function Inspector() {
  const detail = useAppStore((state) => state.detail);
  const detailLoading = useAppStore((state) => state.detailLoading);
  const clips = useAppStore((state) => state.clips);
  const selectedId = useAppStore((state) => state.selectedId);
  const togglePin = useAppStore((state) => state.togglePin);
  const renameClip = useAppStore((state) => state.renameClip);
  const setTags = useAppStore((state) => state.setTags);
  const copy = useAppStore((state) => state.copy);
  const paste = useAppStore((state) => state.paste);
  const regenerate = useAppStore((state) => state.regenerate);
  const removeClip = useAppStore((state) => state.removeClip);
  const clearFilters = useAppStore((state) => state.clearFilters);

  const [editing, setEditing] = useState(false);
  const [titleDraft, setTitleDraft] = useState("");
  const [revealed, setRevealed] = useState(false);
  const [tagDraft, setTagDraft] = useState("");
  const [confirmDelete, setConfirmDelete] = useState(false);
  const titleInput = useRef<HTMLInputElement>(null);

  const selected = clips.find((clip) => clip.id === selectedId) ?? null;
  const active: ClipDetail | null =
    detail ??
    (selected
      ? {
          ...selected,
          textContent: null,
          htmlContent: null,
          mediaPath: null,
          mediaDataUrl: null,
        }
      : null);

  useEffect(() => {
    setEditing(false);
    setTitleDraft(detail?.title ?? "");
    setRevealed(false);
    setTagDraft("");
    setConfirmDelete(false);
  }, [detail?.id, detail?.title]);

  useEffect(() => {
    if (editing) {
      titleInput.current?.focus();
      titleInput.current?.select();
    }
  }, [editing]);

  const commitTitle = async () => {
    if (!active) return;
    const trimmed = titleDraft.trim();
    setEditing(false);
    if (trimmed && trimmed !== active.title) {
      await renameClip(active.id, trimmed);
    } else {
      setTitleDraft(active.title);
    }
  };

  const addTag = async () => {
    if (!active) return;
    const tag = tagDraft
      .trim()
      .toLowerCase()
      .replace(/^#/, "")
      .replace(/\s+/g, "-")
      .slice(0, 32);
    if (!tag) return;
    if (active.tags.includes(tag)) {
      setTagDraft("");
      return;
    }
    setTagDraft("");
    await setTags(active.id, [...active.tags, tag].slice(0, 12));
  };

  if (!active) {
    return (
      <aside className="flex w-[348px] shrink-0 flex-col items-center justify-center bg-panel px-8 text-center">
        {detailLoading ? (
          <Loader2 size={22} className="animate-spin text-subtle" />
        ) : (
          <>
            <div className="relative mb-4 grid size-14 place-items-center rounded-2xl border border-line bg-panel-2">
              <FileText size={24} strokeWidth={1.5} className="text-subtle" />
              <span className="absolute -right-1 -top-1 size-2.5 rounded-full bg-brand-strong ring-4 ring-panel" />
            </div>
            <h2 className="text-[14px] font-semibold">Nothing selected</h2>
            <p className="mt-1.5 max-w-[230px] text-[12px] leading-relaxed text-muted">
              Pick a clip from the timeline to inspect its full content, source and tags.
            </p>
            <button
              type="button"
              onClick={clearFilters}
              className="mt-4 rounded-lg border border-line px-3 py-1.5 text-[12px] font-medium text-muted transition-colors hover:border-line-strong hover:text-fg"
            >
              Show all clips
            </button>
          </>
        )}
      </aside>
    );
  }

  return (
    <aside className="flex w-[348px] shrink-0 flex-col bg-panel">
      <div className="flex items-center gap-2 px-4 pt-4">
        <ClipIcon clip={active} size={30} />
        <div className="min-w-0 flex-1">
          <p className="truncate text-[10px] font-semibold uppercase tracking-[0.13em] text-subtle">
            {active.isSecret ? secretTypeLabel(active.secretType) : categoryLabel(active.category)}
          </p>
          <p className="text-[10.5px] capitalize text-muted">
            {active.contentType === "html" ? "Rich text" : active.contentType}
            {active.charCount > 0 ? ` · ${active.charCount.toLocaleString()} chars` : ""}
          </p>
        </div>
        <button
          type="button"
          onClick={() => void togglePin(active.id)}
          className={`grid size-8 place-items-center rounded-lg border transition-colors ${
            active.isPinned
              ? "border-accent/40 bg-accent-soft text-accent"
              : "border-line bg-panel-2 text-muted hover:border-line-strong hover:text-fg"
          }`}
          aria-label={active.isPinned ? "Unpin clip" : "Pin clip"}
          title={active.isPinned ? "Unpin" : "Pin"}
        >
          {active.isPinned ? <Pin size={14} fill="currentColor" /> : <PinOff size={14} />}
        </button>
      </div>

      <div className="px-4 pb-3 pt-3">
        {editing ? (
          <div className="flex items-start gap-1.5">
            <input
              ref={titleInput}
              value={titleDraft}
              onChange={(event) => setTitleDraft(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter") {
                  event.preventDefault();
                  void commitTitle();
                } else if (event.key === "Escape") {
                  setEditing(false);
                  setTitleDraft(active.title);
                }
              }}
              onBlur={() => void commitTitle()}
              maxLength={160}
              aria-label="Clip title"
              className="w-full rounded-md border border-brand/50 bg-panel-2 px-2 py-1 text-[14.5px] font-semibold leading-snug outline-none"
            />
            <button
              type="button"
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => void commitTitle()}
              className="mt-0.5 grid size-7 shrink-0 place-items-center rounded-md bg-brand-strong text-[#04211e]"
              aria-label="Save title"
            >
              <Check size={14} strokeWidth={2.4} />
            </button>
          </div>
        ) : (
          <div className="group flex items-start gap-1.5">
            <h2
              onDoubleClick={() => {
                setTitleDraft(active.title);
                setEditing(true);
              }}
              className="line-clamp-3 min-w-0 flex-1 break-words text-[15px] font-semibold leading-[1.35] tracking-[-0.01em]"
              title={`${active.title}\n\nDouble-click to rename`}
            >
              {active.title}
            </h2>
            <button
              type="button"
              onClick={() => {
                setTitleDraft(active.title);
                setEditing(true);
              }}
              className="mt-0.5 grid size-6 shrink-0 place-items-center rounded-md text-subtle opacity-0 transition-opacity hover:bg-panel-3 hover:text-fg group-hover:opacity-100 focus-visible:opacity-100"
              aria-label="Rename clip"
            >
              <Pencil size={12} />
            </button>
          </div>
        )}
        <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[10.5px] text-subtle">
          <span className="inline-flex items-center gap-1">
            {active.titleSource === "ai" ? (
              <Sparkles size={10} className="text-brand" />
            ) : null}
            {titleSourceLabel(active.titleSource)} title
          </span>
          <span className="text-line-strong">·</span>
          <span>{active.copyCount} copy{active.copyCount === 1 ? "" : "s"}</span>
          {active.isSecret ? (
            <>
              <span className="text-line-strong">·</span>
              <span className="inline-flex items-center gap-1 text-rose-400">
                <ShieldAlert size={10} />
                Masked
              </span>
            </>
          ) : null}
        </div>
      </div>

      <div className="mx-4 border-t border-line" />

      <div className="scrollarea flex-1 overflow-y-auto px-4 py-4">
        <ContentPreview
          key={active.id}
          detail={active}
          revealed={revealed}
          onToggleReveal={() => setRevealed((value) => !value)}
        />

        <section className="mt-5">
          <h3 className="text-[10px] font-semibold uppercase tracking-[0.13em] text-subtle">
            Details
          </h3>
          <dl className="mt-2 space-y-2 text-[11.5px] leading-[1.5]">
            <MetaRow label="Source">
              <span className="font-medium">{appDisplayName(active.sourceApp)}</span>
              {active.sourceWindow ? (
                <span className="mt-0.5 block truncate text-[10.5px] text-subtle" title={active.sourceWindow}>
                  {active.sourceWindow}
                </span>
              ) : null}
            </MetaRow>
            <MetaRow label="Captured">
              <span title={exactTimestamp(active.createdAt)}>
                {relativeTime(active.createdAt)}
              </span>
              <span className="mt-0.5 block font-mono text-[10px] text-subtle">
                {exactTimestamp(active.createdAt)}
              </span>
            </MetaRow>
            <MetaRow label="Last copy">
              <span title={exactTimestamp(active.lastCopiedAt)}>
                {relativeTime(active.lastCopiedAt)}
              </span>
            </MetaRow>
            {active.sourceUrl ? (
              <MetaRow label="URL">
                <span className="line-clamp-2 break-all text-[10.5px] text-brand">
                  {active.sourceUrl}
                </span>
              </MetaRow>
            ) : null}
            {active.contentType === "image" ? (
              <MetaRow label="Media">
                <span
                  className="block truncate text-[10.5px] text-subtle"
                  title={active.mediaPath ? basename(active.mediaPath) : undefined}
                >
                  PNG stored locally{active.mediaPath ? ` · ${basename(active.mediaPath)}` : ""}
                </span>
              </MetaRow>
            ) : null}
            <MetaRow label="Clip ID">
              <span className="font-mono text-[10.5px] text-subtle">#{active.id}</span>
            </MetaRow>
          </dl>
        </section>

        <section className="mt-5">
          <div className="flex items-center justify-between">
            <h3 className="text-[10px] font-semibold uppercase tracking-[0.13em] text-subtle">
              Tags
            </h3>
            <span className="font-mono text-[9.5px] text-subtle">{active.tags.length}/12</span>
          </div>
          <div className="mt-2 flex flex-wrap items-center gap-1.5">
            {active.tags.map((tag) => (
              <span
                key={tag}
                className="inline-flex h-[22px] items-center gap-1 rounded-full border border-line bg-panel-2 pl-2 pr-1 text-[10.5px] text-muted"
              >
                {tag}
                <button
                  type="button"
                  onClick={() =>
                    void setTags(
                      active.id,
                      active.tags.filter((entry) => entry !== tag),
                    )
                  }
                  className="grid size-4 place-items-center rounded-full text-subtle transition-colors hover:bg-panel-3 hover:text-fg"
                  aria-label={`Remove tag ${tag}`}
                >
                  <X size={9} />
                </button>
              </span>
            ))}
            {active.tags.length < 12 ? (
              <span className="inline-flex h-[22px] items-center gap-1 rounded-full border border-dashed border-line px-1.5 text-subtle focus-within:border-brand/60">
                <Plus size={10} />
                <input
                  value={tagDraft}
                  onChange={(event) => setTagDraft(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter" || event.key === ",") {
                      event.preventDefault();
                      void addTag();
                    }
                  }}
                  placeholder="Add tag"
                  aria-label="Add tag"
                  maxLength={32}
                  className="w-[62px] bg-transparent text-[10.5px] text-fg outline-none placeholder:text-subtle"
                />
              </span>
            ) : null}
          </div>
        </section>

        {active.isSecret && active.secretType ? (
          <div className="mt-5 flex items-start gap-2 rounded-lg border border-rose-500/20 bg-rose-500/5 px-2.5 py-2 text-[10.5px] leading-[1.5] text-muted">
            <ShieldCheck size={13} className="mt-px shrink-0 text-rose-400" />
            <span>
              Detected as <span className="text-fg">{secretTypeLabel(active.secretType)}</span>.
              {active.contentType === "text" ? " Cloud AI is blocked by default." : ""}
            </span>
          </div>
        ) : null}
      </div>

      <div className="border-t border-line p-3">
        {confirmDelete ? (
          <div className="flex items-center gap-2">
            <p className="min-w-0 flex-1 text-[11.5px] leading-tight text-muted">
              Delete this clip permanently?
            </p>
            <button
              type="button"
              onClick={() => {
                void removeClip(active.id);
                setConfirmDelete(false);
              }}
              className="rounded-lg bg-danger px-3 py-1.5 text-[12px] font-semibold text-white transition-opacity hover:opacity-90"
            >
              Delete
            </button>
            <button
              type="button"
              onClick={() => setConfirmDelete(false)}
              className="rounded-lg px-2 py-1.5 text-[12px] font-medium text-muted transition-colors hover:bg-panel-3 hover:text-fg"
            >
              Cancel
            </button>
          </div>
        ) : (
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => void copy(active.id)}
              className="flex h-9 flex-1 items-center justify-center gap-2 rounded-lg bg-brand-strong text-[12.5px] font-semibold text-[#04211e] transition-opacity hover:opacity-90"
            >
              <Copy size={14} strokeWidth={2.2} />
              Copy
              <CornerDownLeft size={11} className="opacity-60" />
            </button>
            <button
              type="button"
              onClick={() => void paste(active.id)}
              className="flex h-9 items-center justify-center gap-1.5 rounded-lg border border-line bg-panel-2 px-2.5 text-[12px] font-medium text-muted transition-colors hover:border-line-strong hover:text-fg"
              title="Paste into the previous app"
            >
              Paste
            </button>
            <button
              type="button"
              onClick={() => void regenerate(active.id)}
              className="grid size-9 place-items-center rounded-lg border border-line bg-panel-2 text-brand transition-colors hover:border-brand/40 hover:bg-brand-soft"
              aria-label="Generate an AI title"
              title="Generate an AI title"
            >
              <Sparkles size={14} />
            </button>
            <button
              type="button"
              onClick={() => setConfirmDelete(true)}
              className="grid size-9 place-items-center rounded-lg border border-line bg-panel-2 text-subtle transition-colors hover:border-danger/40 hover:bg-danger-soft hover:text-danger"
              aria-label="Delete clip"
              title="Delete clip"
            >
              <Trash2 size={14} />
            </button>
          </div>
        )}
      </div>
    </aside>
  );
}

function MetaRow({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="grid grid-cols-[68px_1fr] gap-2">
      <dt className="text-subtle">{label}</dt>
      <dd className="min-w-0 text-muted">{children}</dd>
    </div>
  );
}

function ContentPreview({
  detail,
  revealed,
  onToggleReveal,
}: {
  detail: ClipDetail;
  revealed: boolean;
  onToggleReveal: () => void;
}) {
  const [showHtml, setShowHtml] = useState(false);
  const copy = useAppStore((state) => state.copy);
  const clipped = useMemo(() => {
    const text = detail.htmlContent && showHtml ? detail.htmlContent : (detail.textContent ?? "");
    if (text.length <= 20000) return { text, truncated: false };
    return { text: text.slice(0, 20000), truncated: true };
  }, [detail.textContent, detail.htmlContent, showHtml]);

  const highlighted = useMemo(
    () => highlight(clipped.text, showHtml ? "code" : detail.category),
    [clipped.text, detail.category, showHtml],
  );

  if (detail.isSecret) {
    const secret = detail.textContent ?? "";
    return (
      <section>
        <div className="rounded-lg border border-rose-500/25 bg-rose-500/[0.04]">
          <div className="flex items-center gap-2 border-b border-rose-500/15 px-3 py-2">
            <ShieldCheck size={13} className="text-rose-400" />
            <span className="flex-1 text-[10.5px] font-semibold uppercase tracking-[0.1em] text-rose-400">
              Secret Firewall
            </span>
            <button
              type="button"
              onClick={onToggleReveal}
              className="flex items-center gap-1 rounded-md px-1.5 py-1 text-[10px] font-medium text-muted transition-colors hover:bg-panel-3 hover:text-fg"
            >
              {revealed ? <EyeOff size={11} /> : <Eye size={11} />}
              {revealed ? "Hide" : "Reveal"}
            </button>
          </div>
          <pre className="scrollarea max-h-[180px] overflow-auto whitespace-pre-wrap break-all px-3 py-3 font-mono text-[11px] leading-[1.55] text-fg">
            {revealed ? secret || "—" : maskSecret(secret, detail.secretType)}
          </pre>
          <div className="flex items-center justify-between border-t border-rose-500/15 px-3 py-1.5">
            <span className="text-[9.5px] text-subtle">
              Masked in UI · never sent to cloud AI
            </span>
            <button
              type="button"
              onClick={() => void copy(detail.id, { quiet: true })}
              className="flex items-center gap-1 text-[9.5px] font-medium text-muted transition-colors hover:text-fg"
            >
              <Copy size={9} />
              Copy
            </button>
          </div>
        </div>
      </section>
    );
  }

  if (detail.contentType === "image") {
    return (
      <section>
        <div className="overflow-hidden rounded-lg border border-line bg-panel-2">
          {detail.mediaDataUrl ? (
            <img
              src={detail.mediaDataUrl}
              alt={detail.title}
              className="max-h-[300px] w-full object-contain"
              draggable={false}
            />
          ) : (
            <div className="grid h-32 place-items-center text-[11px] text-subtle">
              Image preview unavailable
            </div>
          )}
        </div>
        <p className="mt-1.5 flex items-center gap-1 text-[9.5px] text-subtle">
          <FileText size={9} />
          Original stays on this device
        </p>
      </section>
    );
  }

  if (detail.contentType === "files") {
    const files = fileNamesFromJson(detail.textContent);
    return (
      <section>
        <div className="overflow-hidden rounded-lg border border-line">
          {files.slice(0, 8).map((file, index) => (
            <div
              key={`${file}-${index}`}
              className="flex items-center gap-2 border-b border-line bg-panel-2 px-2.5 py-2 last:border-b-0"
            >
              <FileText size={13} className="shrink-0 text-amber-500" />
              <div className="min-w-0 flex-1">
                <p className="truncate text-[11.5px] font-medium">{basename(file)}</p>
                <p className="truncate font-mono text-[9px] text-subtle" title={file}>
                  {file}
                </p>
              </div>
            </div>
          ))}
          {files.length > 8 ? (
            <div className="bg-panel-2 px-2.5 py-1.5 text-[10px] text-subtle">
              +{files.length - 8} more files
            </div>
          ) : null}
        </div>
      </section>
    );
  }

  return (
    <section>
      <div className="flex items-center gap-2 pb-1.5">
        <span className="text-[10px] font-semibold uppercase tracking-[0.13em] text-subtle">
          Content
        </span>
        {highlighted ? (
          <span className="rounded bg-panel-3 px-1.5 py-px font-mono text-[8.5px] uppercase text-subtle">
            {highlighted.language}
          </span>
        ) : null}
        <span className="ml-auto font-mono text-[9px] text-subtle">
          {clipped.text.split("\n").length} lines
        </span>
        {detail.htmlContent ? (
          <button
            type="button"
            onClick={() => setShowHtml((value) => !value)}
            className="rounded px-1.5 py-0.5 text-[9px] font-medium text-muted transition-colors hover:bg-panel-3 hover:text-fg"
          >
            {showHtml ? "Plain" : "HTML"}
          </button>
        ) : null}
      </div>
      <div className="scrollarea max-h-[300px] overflow-auto rounded-lg border border-line bg-panel-2">
        {highlighted ? (
          <pre className="min-w-full p-3 font-mono text-[10.5px] leading-[1.6]">
            <code dangerouslySetInnerHTML={{ __html: highlighted.html }} />
          </pre>
        ) : (
          <pre className="whitespace-pre-wrap break-words p-3 text-[11.5px] leading-[1.6] text-muted">
            {clipped.text || "—"}
          </pre>
        )}
      </div>
      {clipped.truncated ? (
        <p className="mt-1.5 text-[9.5px] text-subtle">
          Preview limited to 20,000 characters. Copy gives you the full clip.
        </p>
      ) : null}
    </section>
  );
}
