import { useEffect, useRef, useState } from "react";
import { Pause, Play, Search, Settings, X } from "lucide-react";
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
      className="flex h-[56px] shrink-0 items-center gap-4 border-b border-line bg-panel px-4"
    >
      <div className="flex items-center gap-2.5">
        <Logo size={26} />
        <div className="flex items-baseline gap-2">
          <span className="text-[14.5px] font-semibold tracking-[-0.01em]">ClipCatch</span>
          <span className="text-[10.5px] text-subtle">Local</span>
        </div>
      </div>

      <div className="mx-auto w-full max-w-[520px]" data-no-drag>
        <label className="group relative flex h-8 items-center rounded-md border border-line bg-panel-2 transition-colors focus-within:border-line-strong focus-within:bg-panel">
          <Search
            size={14}
            className="pointer-events-none absolute left-2.5 text-subtle"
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
            placeholder="Search clips"
            spellCheck={false}
            autoComplete="off"
            aria-label="Search clips"
            className="h-full w-full bg-transparent pl-8 pr-24 text-[12.5px] outline-none placeholder:text-subtle"
          />
          {value ? (
            <button
              type="button"
              onClick={() => {
                setValue("");
                setQuery("");
                inputRef.current?.focus();
              }}
              className="absolute right-14 grid size-5 place-items-center rounded text-subtle transition-colors hover:bg-panel-3 hover:text-fg"
              aria-label="Clear search"
            >
              <X size={12} />
            </button>
          ) : null}
          <span className="pointer-events-none absolute right-2 flex items-center gap-1">
            <kbd className="kbd">Ctrl</kbd>
            <kbd className="kbd">K</kbd>
          </span>
        </label>
      </div>

      <div className="flex items-center gap-1.5" data-no-drag>
        <button
          type="button"
          onClick={togglePause}
          className={`flex h-8 items-center gap-2 rounded-md border px-2.5 text-[11.5px] font-medium transition-colors duration-150 ${
            paused
              ? "border-amber/40 bg-amber-soft text-amber"
              : "border-line bg-panel text-muted hover:border-line-strong hover:text-fg"
          }`}
          aria-pressed={paused}
          title={paused ? "Resume clipboard capture" : "Pause clipboard capture"}
        >
          {paused ? (
            <Play size={12} strokeWidth={2.2} />
          ) : (
            <Pause size={12} strokeWidth={2.2} />
          )}
          <span>{paused ? "Paused" : "Capturing"}</span>
          <span
            className={`size-1.5 rounded-full ${
              paused ? "bg-amber" : "bg-emerald-500"
            }`}
            aria-hidden="true"
          />
        </button>

        <button
          type="button"
          onClick={quickAccess}
          className="flex h-8 shrink-0 items-center gap-2 whitespace-nowrap rounded-md border border-line bg-panel px-2.5 text-[11.5px] font-medium text-muted transition-colors hover:border-line-strong hover:text-fg"
          title="Open Quick Access overlay"
        >
          <span className="hidden min-[720px]:inline">Quick Access</span>
          <span className="flex items-center gap-1">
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
          className="grid size-8 place-items-center rounded-md border border-line bg-panel text-muted transition-colors hover:border-line-strong hover:text-fg"
          aria-label="Settings"
          title="Settings (Ctrl+,)"
        >
          <Settings size={14} strokeWidth={1.9} />
        </button>
      </div>
    </header>
  );
}
