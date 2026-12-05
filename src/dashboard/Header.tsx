import { useEffect, useRef, useState } from "react";
import { Pause, Play, Search, Settings, Sparkles, X } from "lucide-react";
import * as api from "../lib/api";
import { parseShortcutParts } from "../lib/format";
import { useAppStore } from "../lib/store";
import { Logo } from "../components/Logo";

export function Header() {
  const query = useAppStore((state) => state.query);
  const setQuery = useAppStore((state) => state.setQuery);
  const paused = useAppStore((state) => state.paused);
  const togglePause = useAppStore((state) => state.togglePause);
  const openSettings = useAppStore((state) => state.openSettings);
  const focusPulse = useAppStore((state) => state.focusPulse);
  const toast = useAppStore((state) => state.toast);
  const settings = useAppStore((state) => state.settings);
  const [value, setValue] = useState(query);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setValue(query);
  }, [query]);

  useEffect(() => {
    if (value === query) return;
    const timer = window.setTimeout(() => setQuery(value), 170);
    return () => window.clearTimeout(timer);
  }, [value, query, setQuery]);

  useEffect(() => {
    if (focusPulse > 0) {
      inputRef.current?.focus();
      inputRef.current?.select();
    }
  }, [focusPulse]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        inputRef.current?.focus();
        inputRef.current?.select();
      }
      if ((event.ctrlKey || event.metaKey) && event.key === ",") {
        event.preventDefault();
        openSettings();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [openSettings]);

  const quickAccess = async () => {
    try {
      await api.openQuickAccess();
    } catch (error) {
      toast("error", "Could not open Quick Access", api.errorMessage(error));
    }
  };

  return (
    <header
      data-drag-region
      className="flex h-[60px] shrink-0 items-center gap-4 border-b border-line bg-panel px-4"
    >
      <div className="flex items-center gap-2.5">
        <Logo size={30} />
        <div className="flex items-baseline gap-2">
          <span className="text-[15px] font-semibold tracking-[-0.01em]">ClipVault</span>
          <span className="rounded border border-line px-1.5 py-px font-mono text-[9px] font-medium uppercase tracking-[0.14em] text-subtle">
            Local
          </span>
        </div>
      </div>

      <div className="mx-auto w-full max-w-[560px]" data-no-drag>
        <label className="group relative flex h-9 items-center rounded-lg border border-line bg-panel-2 transition-colors focus-within:border-brand/60 focus-within:bg-panel">
          <Search
            size={15}
            className="pointer-events-none absolute left-3 text-subtle"
            strokeWidth={2}
          />
          <input
            ref={inputRef}
            id="clip-search"
            value={value}
            onChange={(event) => setValue(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Escape") {
                setValue("");
                setQuery("");
                inputRef.current?.blur();
              }
            }}
            placeholder="Search titles, content, apps or tags…"
            spellCheck={false}
            autoComplete="off"
            aria-label="Search clips"
            className="h-full w-full bg-transparent pl-9 pr-20 text-[13px] outline-none placeholder:text-subtle"
          />
          {value ? (
            <button
              type="button"
              onClick={() => {
                setValue("");
                setQuery("");
                inputRef.current?.focus();
              }}
              className="absolute right-11 grid size-6 place-items-center rounded-md text-subtle transition-colors hover:bg-panel-3 hover:text-fg"
              aria-label="Clear search"
            >
              <X size={13} />
            </button>
          ) : null}
          <span className="pointer-events-none absolute right-2.5 flex items-center gap-1">
            <kbd className="kbd">Ctrl</kbd>
            <kbd className="kbd">K</kbd>
          </span>
        </label>
      </div>

      <div className="flex items-center gap-1.5" data-no-drag>
        <button
          type="button"
          onClick={togglePause}
          className={`flex h-8 items-center gap-2 rounded-lg border px-2.5 text-[12px] font-medium transition-colors duration-150 ${
            paused
              ? "border-amber/40 bg-amber-soft text-amber"
              : "border-line bg-panel-2 text-muted hover:border-line-strong hover:text-fg"
          }`}
          aria-pressed={paused}
          title={paused ? "Resume clipboard capture" : "Pause clipboard capture"}
        >
          {paused ? (
            <Play size={13} strokeWidth={2.2} />
          ) : (
            <Pause size={13} strokeWidth={2.2} />
          )}
          <span className={paused ? "" : "hidden xl:inline"}>
            {paused ? "Paused" : "Capturing"}
          </span>
          {!paused ? (
            <span className="size-1.5 rounded-full bg-emerald-400" aria-hidden="true" />
          ) : null}
        </button>

        <button
          type="button"
          onClick={quickAccess}
          className="flex h-8 items-center gap-2 rounded-lg border border-line bg-panel-2 px-2.5 text-[12px] font-medium text-muted transition-colors hover:border-line-strong hover:text-fg"
          title="Open Quick Access overlay"
        >
          <Sparkles size={13} strokeWidth={2} className="text-brand" />
          <span className="hidden lg:inline">Quick Access</span>
          <span className="hidden items-center gap-1 lg:flex">
            {parseShortcutParts(settings?.overlayShortcut ?? "Alt+V").map((part) => (
              <kbd key={part} className="kbd">
                {part}
              </kbd>
            ))}
          </span>
        </button>

        <button
          type="button"
          onClick={() => openSettings()}
          className="grid size-8 place-items-center rounded-lg border border-line bg-panel-2 text-muted transition-colors hover:border-line-strong hover:text-fg"
          aria-label="Settings"
          title="Settings (Ctrl+,)"
        >
          <Settings size={15} strokeWidth={1.9} />
        </button>
      </div>
    </header>
  );
}
