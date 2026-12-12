import { useEffect, useRef, useState } from "react";
import { open, save } from "@tauri-apps/plugin-dialog";
import {
  ArrowDownToLine,
  ArrowUpFromLine,
  Check,
  Cloud,
  CloudOff,
  Database,
  Eye,
  EyeOff,
  FolderCog,
  FolderOpen,
  HardDrive,
  Info,
  Keyboard,
  Laptop,
  Loader2,
  Lock,
  Moon,
  RefreshCw,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Sun,
  TriangleAlert,
  X,
} from "lucide-react";
import * as api from "../lib/api";
import { basename, compactPath, formatBytes, parseShortcutParts } from "../lib/format";
import { useAppStore, type SettingsTab } from "../lib/store";
import { Logo } from "../components/Logo";
import { ConfirmAction, Keys, SettingRow, SettingsSection, Switch } from "../components/ui";

const tabs: Array<{ key: SettingsTab; label: string; icon: typeof SlidersHorizontal }> = [
  { key: "general", label: "General", icon: SlidersHorizontal },
  { key: "ai", label: "AI & Gemini", icon: Sparkles },
  { key: "privacy", label: "Privacy & Data", icon: ShieldCheck },
  { key: "about", label: "About", icon: Info },
];

const tabTitles: Record<SettingsTab, { title: string; description: string }> = {
  general: {
    title: "General",
    description: "Startup, quick access, appearance and local storage.",
  },
  ai: {
    title: "AI & Gemini",
    description: "Optional second-tier titling. Local rules always run first.",
  },
  privacy: {
    title: "Privacy & Data",
    description: "The Secret Firewall, excluded apps and backup controls.",
  },
  about: {
    title: "About ClipCatch",
    description: "A persistent, local-first clipboard for Windows.",
  },
};

export function SettingsDialog() {
  const isOpen = useAppStore((state) => state.settingsOpen);
  const tab = useAppStore((state) => state.settingsTab);
  const setTab = useAppStore((state) => state.setSettingsTab);
  const close = useAppStore((state) => state.closeSettings);
  const settings = useAppStore((state) => state.settings);
  const updateInfo = useAppStore((state) => state.updateInfo);

  const panelRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const previousFocus = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    previousFocus.current = document.activeElement as HTMLElement | null;
    const timer = window.setTimeout(() => closeRef.current?.focus(), 30);
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        close();
        return;
      }
      if (event.key !== "Tab" || !panelRef.current) return;
      const focusable = panelRef.current.querySelectorAll<HTMLElement>(
        'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
      );
      if (focusable.length === 0) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("keydown", onKeyDown);
      previousFocus.current?.focus();
    };
  }, [isOpen, close]);

  useEffect(() => {
    if (!isOpen) return;
    contentRef.current?.scrollTo({ top: 0 });
  }, [isOpen, tab]);

  if (!isOpen || !settings) return null;

  return (
    <div
      className="animate-fade-in fixed inset-0 z-50 flex items-center justify-center bg-black/35 p-5"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) close();
      }}
    >
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-label="ClipCatch settings"
        className="animate-rise-in flex h-[620px] max-h-[calc(100vh-40px)] w-[900px] max-w-[calc(100vw-40px)] overflow-hidden rounded-lg border border-line-strong bg-panel"
      >
        <div className="flex w-[208px] shrink-0 flex-col border-r border-line bg-panel-2">
          <div className="flex items-center gap-2.5 px-4 pb-4 pt-4">
            <Logo size={28} />
            <div>
              <p className="text-[13px] font-semibold">Settings</p>
              <p className="text-[10.5px] text-subtle">
                ClipCatch
              </p>
            </div>
          </div>
          <nav className="flex-1 px-2" aria-label="Settings sections">
            {tabs.map((entry) => {
              const Icon = entry.icon;
              const active = tab === entry.key;
              return (
                <button
                  key={entry.key}
                  type="button"
                  onClick={() => setTab(entry.key)}
                  className={`mb-0.5 flex h-9 w-full items-center gap-2.5 rounded-md px-2.5 text-[12px] transition-colors ${
                    active
                      ? "bg-panel-3 font-medium text-fg"
                      : "text-muted hover:bg-panel-3 hover:text-fg"
                  }`}
                  aria-current={active ? "page" : undefined}
                >
                  <Icon size={14} strokeWidth={1.9} />
                  {entry.label}
                  {entry.key === "about" && updateInfo ? (
                    <>
                      <span
                        className="ml-auto size-1.5 rounded-full bg-brand"
                        aria-hidden="true"
                      />
                      <span className="sr-only">Update available</span>
                    </>
                  ) : null}
                </button>
              );
            })}
          </nav>
          <div className="border-t border-line px-4 py-3">
            <p className="font-mono text-[9.5px] text-subtle">v{settings.version}</p>
            <p className="mt-0.5 text-[9.5px] leading-tight text-subtle">
              Local-first · Windows
            </p>
          </div>
        </div>

        <div className="flex min-w-0 flex-1 flex-col">
          <div className="flex shrink-0 items-start gap-4 border-b border-line px-6 py-4">
            <div className="min-w-0 flex-1">
              <h2 className="text-[15px] font-semibold tracking-[-0.01em]">
                {tabTitles[tab].title}
              </h2>
              <p className="mt-0.5 text-[11.5px] text-muted">{tabTitles[tab].description}</p>
            </div>
            <button
              ref={closeRef}
              type="button"
              onClick={close}
              className="grid size-7 place-items-center rounded-md text-subtle transition-colors hover:bg-panel-3 hover:text-fg"
              aria-label="Close settings"
            >
              <X size={16} />
            </button>
          </div>

          <div
            ref={contentRef}
            className="scrollarea min-h-0 flex-1 overflow-y-auto px-6 py-4"
          >
            {tab === "general" ? <GeneralTab /> : null}
            {tab === "ai" ? <AiTab /> : null}
            {tab === "privacy" ? <PrivacyTab /> : null}
            {tab === "about" ? <AboutTab /> : null}
          </div>

          <div className="flex shrink-0 items-center gap-2 border-t border-line px-6 py-2.5 text-[9.5px] text-subtle">
            <Check size={11} className="text-brand" />
            Changes save automatically
            <span className="ml-auto">Ctrl+, to reopen</span>
          </div>
        </div>
      </div>
    </div>
  );
}

function GeneralTab() {
  const settings = useAppStore((state) => state.settings)!;
  const saveSettings = useAppStore((state) => state.saveSettings);
  const toast = useAppStore((state) => state.toast);
  const [capturing, setCapturing] = useState(false);
  const [shortcutDraft, setShortcutDraft] = useState(settings.overlayShortcut);
  const [changingStorage, setChangingStorage] = useState(false);

  useEffect(() => {
    if (!capturing) setShortcutDraft(settings.overlayShortcut);
  }, [settings.overlayShortcut, capturing]);

  useEffect(() => {
    if (!capturing) return;
    const onKeyDown = (event: KeyboardEvent) => {
      event.preventDefault();
      event.stopPropagation();
      if (event.key === "Escape") {
        setCapturing(false);
        return;
      }
      if (["Control", "Alt", "Shift", "Meta"].includes(event.key)) return;
      const modifiers: string[] = [];
      if (event.ctrlKey) modifiers.push("Ctrl");
      if (event.altKey) modifiers.push("Alt");
      if (event.shiftKey) modifiers.push("Shift");
      if (event.metaKey) modifiers.push("Meta");
      const key = normalizeShortcutKey(event);
      if (!key) return;
      if (modifiers.length === 0) {
        toast("info", "Add a modifier", "Use Alt, Ctrl or the Windows key in the shortcut.");
        return;
      }
      const combination = [...modifiers, key].join("+");
      setShortcutDraft(combination);
      setCapturing(false);
      void saveSettings({ overlayShortcut: combination });
    };
    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, [capturing, saveSettings, toast]);

  const changeStorage = async () => {
    if (!api.isTauri) {
      toast("info", "Desktop only", "Storage folders are picked in the ClipCatch desktop app.");
      return;
    }
    setChangingStorage(true);
    try {
      const selection = await open({
        directory: true,
        multiple: false,
        defaultPath: settings.storageRoot,
        title: "Choose a ClipCatch storage folder",
      });
      if (typeof selection === "string" && selection !== settings.storageRoot) {
        await saveSettings({ storageRoot: selection });
      }
    } catch (error) {
      toast("error", "Could not change storage", api.errorMessage(error));
    } finally {
      setChangingStorage(false);
    }
  };

  const openStorage = async () => {
    try {
      await api.openStorageFolder();
    } catch (error) {
      toast("error", "Could not open the folder", api.errorMessage(error));
    }
  };

  return (
    <>
      <SettingsSection title="Startup">
        <div className="rounded-lg border border-line bg-panel-2 px-3">
          <SettingRow
            title="Launch ClipCatch at login"
            description="Start quietly in the tray so clipboard history survives a reboot."
          >
            <Switch
              label="Launch at login"
              checked={settings.autostart}
              onChange={(checked) => void saveSettings({ autostart: checked }, { silent: true })}
            />
          </SettingRow>
          <SettingRow
            title="Start minimized"
            description="Open the dashboard only when you click the tray icon."
          >
            <Switch
              label="Start minimized"
              checked={settings.startMinimized}
              onChange={(checked) => void saveSettings({ startMinimized: checked }, { silent: true })}
            />
          </SettingRow>
        </div>
      </SettingsSection>

      <SettingsSection title="Quick access">
        <div className="rounded-lg border border-line bg-panel-2 px-3">
          <SettingRow
            stack
            title="Overlay shortcut"
            description="Opens the search overlay from anywhere in Windows. Needs Alt, Ctrl or the Windows key."
          >
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setCapturing(true)}
                className={`flex h-8 min-w-[122px] items-center justify-center gap-1 rounded-lg border px-2.5 text-[11px] font-medium transition-colors ${
                  capturing
                    ? "border-line-strong bg-panel-3 text-fg"
                    : "border-line bg-panel text-muted hover:border-line-strong hover:text-fg"
                }`}
              >
                {capturing ? (
                  <span className="animate-pulse">Press keys…</span>
                ) : (
                  <Keys parts={parseShortcutParts(shortcutDraft)} />
                )}
              </button>
              <button
                type="button"
                onClick={() => {
                  setShortcutDraft("Alt+V");
                  void saveSettings({ overlayShortcut: "Alt+V" });
                }}
                className="h-8 rounded-lg border border-line px-2 text-[10.5px] font-medium text-muted transition-colors hover:border-line-strong hover:text-fg"
              >
                Reset
              </button>
            </div>
          </SettingRow>
        </div>
        {capturing ? (
          <p className="mt-1.5 text-[10.5px] text-brand">
            Listening for the next key combination. Escape cancels.
          </p>
        ) : null}
      </SettingsSection>

      <SettingsSection title="Appearance">
        <div className="rounded-lg border border-line bg-panel-2 px-3">
          <SettingRow
            stack
            title="Theme"
            description="Applies to the dashboard and the quick-access overlay."
          >
            <div className="flex rounded-lg border border-line bg-panel p-0.5">
              {[
                { value: "light", label: "Light", icon: Sun },
                { value: "dark", label: "Dark", icon: Moon },
                { value: "system", label: "System", icon: Laptop },
              ].map((entry) => {
                const Icon = entry.icon;
                const active = settings.theme === entry.value;
                return (
                  <button
                    key={entry.value}
                    type="button"
                    onClick={() => void saveSettings({ theme: entry.value }, { silent: true })}
                    className={`flex h-7 items-center gap-1.5 rounded-md px-2.5 text-[10.5px] font-medium transition-colors ${
                      active
                        ? "bg-panel-3 text-fg"
                        : "text-muted hover:bg-panel-2 hover:text-fg"
                    }`}
                    aria-pressed={active}
                  >
                    <Icon size={11} />
                    {entry.label}
                  </button>
                );
              })}
            </div>
          </SettingRow>
        </div>
      </SettingsSection>

      <SettingsSection title="History">
        <div className="rounded-lg border border-line bg-panel-2 px-3">
          <SettingRow
            title="Retention"
            description="Pinned clips are never pruned. Deleting media is permanent."
          >
            <select
              value={settings.retentionDays ?? 0}
              onChange={(event) =>
                void saveSettings({ retentionDays: Number(event.target.value) }, { silent: true })
              }
              className="h-8 rounded-lg border border-line-strong bg-panel px-2 pr-7 text-[11.5px] outline-none focus:border-brand"
              aria-label="Retention period"
            >
              <option value={0}>Keep forever</option>
              <option value={7}>7 days</option>
              <option value={30}>30 days</option>
              <option value={90}>90 days</option>
              <option value={180}>180 days</option>
              <option value={365}>1 year</option>
            </select>
          </SettingRow>
        </div>
      </SettingsSection>

      <SettingsSection title="Storage">
        <div className="rounded-lg border border-line bg-panel-2 p-3">
          <div className="flex items-start gap-3">
            <span className="grid size-9 shrink-0 place-items-center rounded-lg border border-line bg-panel text-muted">
              <HardDrive size={15} strokeWidth={1.8} />
            </span>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2">
                <p className="text-[12.5px] font-medium">Local library</p>
                <span className="rounded bg-panel-3 px-1.5 py-px text-[9.5px] font-medium text-subtle">
                  On this device
                </span>
              </div>
              <p
                className="mt-1 truncate font-mono text-[10.5px] text-subtle"
                title={settings.storageRoot}
              >
                {compactPath(settings.storageRoot)}
              </p>
              <p className="mt-1 text-[11px] leading-[1.5] text-muted">
                Database, images and backups live together. Changing the folder moves your clips.
              </p>
            </div>
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-line pt-3">
            <button
              type="button"
              onClick={() => void openStorage()}
              className="flex h-7 items-center gap-1.5 rounded-md border border-line bg-panel px-2 text-[10.5px] font-medium text-muted transition-colors hover:border-line-strong hover:text-fg"
            >
              <FolderOpen size={11} />
              Open folder
            </button>
            <button
              type="button"
              disabled={changingStorage}
              onClick={() => void changeStorage()}
              className="flex h-7 items-center gap-1.5 rounded-md border border-line px-2 text-[10.5px] font-medium text-muted transition-colors hover:border-line-strong hover:text-fg disabled:opacity-50"
            >
              {changingStorage ? (
                <Loader2 size={11} className="animate-spin" />
              ) : (
                <FolderCog size={11} />
              )}
              Change folder…
            </button>
            <span className="ml-auto text-[10px] text-subtle">SQLite · WAL · FTS5</span>
          </div>
        </div>
      </SettingsSection>
    </>
  );
}

function AiTab() {
  const settings = useAppStore((state) => state.settings)!;
  const saveSettings = useAppStore((state) => state.saveSettings);
  const saveAiKey = useAppStore((state) => state.saveAiKey);
  const removeAiKey = useAppStore((state) => state.removeAiKey);
  const fetchModels = useAppStore((state) => state.fetchModels);
  const setTab = useAppStore((state) => state.setSettingsTab);
  const [keyDraft, setKeyDraft] = useState("");
  const [showKey, setShowKey] = useState(false);
  const [savingKey, setSavingKey] = useState(false);
  const [fetching, setFetching] = useState(false);
  const [confirmRemove, setConfirmRemove] = useState(false);

  const activeModel = settings.aiModels.find((model) => model.id === settings.aiModel);
  const fallbackModel = settings.aiModels.find(
    (model) => model.id === settings.aiFallbackModel,
  );

  const connect = async () => {
    if (keyDraft.trim().length < 20) return;
    setSavingKey(true);
    try {
      const ok = await saveAiKey(keyDraft.trim());
      if (ok) {
        setKeyDraft("");
        setShowKey(false);
      }
    } finally {
      setSavingKey(false);
    }
  };

  const refreshModels = async () => {
    setFetching(true);
    try {
      await fetchModels();
    } finally {
      setFetching(false);
    }
  };

  return (
    <>
      <div className="mb-5 flex items-start gap-3 rounded-lg border border-line bg-panel-2 p-3.5">
        <span
          className={`grid size-9 shrink-0 place-items-center rounded-lg ${
            settings.hasAiKey ? "bg-brand-soft text-brand" : "bg-panel-3 text-muted"
          }`}
        >
          {settings.hasAiKey ? <Cloud size={17} strokeWidth={1.9} /> : <CloudOff size={17} strokeWidth={1.9} />}
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-[12.5px] font-semibold">
            {settings.hasAiKey ? "Gemini is connected" : "No Gemini API key yet"}
          </p>
          <p className="mt-0.5 text-[11px] leading-[1.5] text-muted">
            {settings.hasAiKey
              ? "The key is stored in Windows Credential Manager — never in config files, the database or logs."
              : "Local titles and categories work without a key. Gemini only adds a smarter second-tier title."}
          </p>
        </div>
        {settings.hasAiKey ? (
          <span className="flex items-center gap-1.5 rounded border border-line bg-panel px-2 py-0.5 text-[9.5px] font-medium text-muted">
            <span className="size-1.5 rounded-full bg-emerald-500" />
            Connected
          </span>
        ) : null}
      </div>

      <SettingsSection title="API key">
        <div className="rounded-lg border border-line bg-panel-2 p-3">
          {confirmRemove ? (
            <div className="flex items-center gap-2">
              <p className="min-w-0 flex-1 text-[11.5px] text-muted">
                Remove the saved Gemini key from Windows Credential Manager?
              </p>
              <button
                type="button"
                onClick={() => {
                  void removeAiKey();
                  setConfirmRemove(false);
                }}
                className="rounded-md bg-danger px-2.5 py-1.5 text-[11px] font-semibold text-white"
              >
                Remove
              </button>
              <button
                type="button"
                onClick={() => setConfirmRemove(false)}
                className="rounded-md px-2 py-1.5 text-[11px] text-muted hover:bg-panel-3 hover:text-fg"
              >
                Cancel
              </button>
            </div>
          ) : (
            <>
              <div className="flex items-center justify-between">
                <label
                  htmlFor="gemini-key"
                  className="text-[11px] font-medium text-muted"
                >
                  {settings.hasAiKey ? "Replace API key" : "Gemini API key"}
                </label>
                {settings.hasAiKey ? (
                  <button
                    type="button"
                    onClick={() => setConfirmRemove(true)}
                    className="text-[10.5px] font-medium text-danger transition-opacity hover:opacity-80"
                  >
                    Remove key
                  </button>
                ) : null}
              </div>
              <div className="mt-1.5 flex gap-2">
                <div className="relative flex-1">
                  <input
                    id="gemini-key"
                    type={showKey ? "text" : "password"}
                    value={keyDraft}
                    onChange={(event) => setKeyDraft(event.target.value)}
                    onKeyDown={(event) => {
                      if (event.key === "Enter") void connect();
                    }}
                    placeholder={
                      settings.hasAiKey ? "Paste a new key to replace the saved one" : "AIza…"
                    }
                    spellCheck={false}
                    autoComplete="off"
                    className="h-9 w-full rounded-lg border border-line-strong bg-panel px-2.5 pr-9 font-mono text-[11px] outline-none placeholder:font-sans placeholder:text-subtle focus:border-brand"
                  />
                  <button
                    type="button"
                    onClick={() => setShowKey((value) => !value)}
                    className="absolute right-1 top-1 grid size-7 place-items-center rounded-md text-subtle transition-colors hover:bg-panel-3 hover:text-fg"
                    aria-label={showKey ? "Hide API key" : "Show API key"}
                  >
                    {showKey ? <EyeOff size={13} /> : <Eye size={13} />}
                  </button>
                </div>
                <button
                  type="button"
                  disabled={keyDraft.trim().length < 20 || savingKey}
                  onClick={() => void connect()}
                  className="flex h-9 items-center gap-1.5 rounded-lg bg-brand-strong px-3 text-[11.5px] font-semibold text-on-brand transition-opacity hover:opacity-90 disabled:opacity-40"
                >
                  {savingKey ? <Loader2 size={12} className="animate-spin" /> : null}
                  {savingKey ? "Verifying…" : "Save & verify"}
                </button>
              </div>
              <p className="mt-2 flex items-center gap-1.5 text-[10px] leading-[1.5] text-subtle">
                <Lock size={10} className="shrink-0" />
                The key is verified against the Gemini model list before it is stored.
              </p>
            </>
          )}
        </div>
      </SettingsSection>

      <SettingsSection title="Auto-titling">
        <div className="rounded-lg border border-line bg-panel-2 px-3">
          <SettingRow
            title="Gemini smart titles"
            description="After the local rule engine writes a title, Gemini may refine it and add tags. Runs in the background; the UI never waits."
          >
            <Switch
              label="Gemini smart titles"
              checked={settings.aiEnabled}
              onChange={(checked) => void saveSettings({ aiEnabled: checked }, { silent: true })}
            />
          </SettingRow>
          <SettingRow
            title="Primary model"
            description={activeModel?.description ?? "Load models after adding a key."}
          >
            <select
              value={settings.aiModel}
              onChange={(event) =>
                void saveSettings({ aiModel: event.target.value }, { silent: true })
              }
              disabled={settings.aiModels.length === 0}
              className="h-8 max-w-[220px] rounded-lg border border-line-strong bg-panel px-2 pr-7 text-[11px] outline-none focus:border-brand disabled:opacity-50"
              aria-label="Primary Gemini model"
            >
              {settings.aiModels.length === 0 ? (
                <option value={settings.aiModel}>{settings.aiModel}</option>
              ) : (
                settings.aiModels.map((model) => (
                  <option key={model.id} value={model.id}>
                    {model.displayName}
                  </option>
                ))
              )}
            </select>
          </SettingRow>
          <SettingRow
            title="Fallback model"
            description={fallbackModel?.description ?? "Used when the primary model is unavailable."}
          >
            <select
              value={settings.aiFallbackModel}
              onChange={(event) =>
                void saveSettings({ aiFallbackModel: event.target.value }, { silent: true })
              }
              disabled={settings.aiModels.length === 0}
              className="h-8 max-w-[220px] rounded-lg border border-line-strong bg-panel px-2 pr-7 text-[11px] outline-none focus:border-brand disabled:opacity-50"
              aria-label="Fallback Gemini model"
            >
              {settings.aiModels.length === 0 ? (
                <option value={settings.aiFallbackModel}>{settings.aiFallbackModel}</option>
              ) : (
                settings.aiModels.map((model) => (
                  <option key={model.id} value={model.id}>
                    {model.displayName}
                  </option>
                ))
              )}
            </select>
          </SettingRow>
        </div>
        <div className="mt-2 flex items-center gap-2">
          <button
            type="button"
            onClick={() => void refreshModels()}
            disabled={!settings.hasAiKey || fetching}
            className="flex h-7 items-center gap-1.5 rounded-md border border-line px-2 text-[10.5px] font-medium text-muted transition-colors hover:border-line-strong hover:text-fg disabled:opacity-40"
          >
            <RefreshCw size={11} className={fetching ? "animate-spin" : ""} />
            Refresh model list
          </button>
          <span className="text-[10px] text-subtle">
            {settings.aiModels.length} models available
          </span>
        </div>
      </SettingsSection>

      <SettingsSection title="Secret handling">
        <div className="flex items-center gap-3 rounded-lg border border-danger/20 bg-danger-soft p-3">
          <ShieldCheck size={16} className="shrink-0 text-danger" />
          <div className="min-w-0 flex-1">
            <p className="text-[11.5px] font-medium">
              {settings.secretCloudPolicy === "metadata_only"
                ? "Metadata-only cloud titles"
                : "Cloud AI blocked for secrets"}
            </p>
            <p className="mt-0.5 text-[10.5px] leading-[1.5] text-muted">
              {settings.secretCloudPolicy === "metadata_only"
                ? "Only a redacted placeholder and source metadata can be sent. Raw values never leave this device."
                : "Detected credentials are titled locally and never sent to Gemini."}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setTab("privacy")}
            className="shrink-0 rounded-md border border-line px-2 py-1 text-[10px] font-medium text-muted transition-colors hover:border-line-strong hover:text-fg"
          >
            Change
          </button>
        </div>
      </SettingsSection>
    </>
  );
}

function PrivacyTab() {
  const settings = useAppStore((state) => state.settings)!;
  const saveSettings = useAppStore((state) => state.saveSettings);
  const clearUnpinned = useAppStore((state) => state.clearUnpinned);
  const clearAll = useAppStore((state) => state.clearAll);
  const toast = useAppStore((state) => state.toast);
  const refresh = useAppStore((state) => state.refresh);
  const [appDraft, setAppDraft] = useState("");
  const [backupBusy, setBackupBusy] = useState<"export" | "import" | null>(null);
  const [backupNote, setBackupNote] = useState<string | null>(null);
  const [backupPassword, setBackupPassword] = useState("");
  const [showBackupPassword, setShowBackupPassword] = useState(false);

  const addExcludedApp = async () => {
    const name = appDraft.trim();
    if (!name) return;
    if (settings.excludedApps.some((entry) => entry.toLowerCase() === name.toLowerCase())) {
      setAppDraft("");
      return;
    }
    setAppDraft("");
    await saveSettings(
      { excludedApps: [...settings.excludedApps, name] },
      { silent: true },
    );
  };

  const removeExcludedApp = async (name: string) => {
    await saveSettings(
      { excludedApps: settings.excludedApps.filter((entry) => entry !== name) },
      { silent: true },
    );
  };

  const exportArchive = async () => {
    const password = backupPassword.trim();
    if (password.length < 8) {
      toast(
        "error",
        "Add a backup password",
        "Use at least 8 characters. The password encrypts the export and cannot be recovered.",
      );
      return;
    }
    setBackupBusy("export");
    try {
      const defaultPath = `ClipCatch-backup-${new Date().toISOString().slice(0, 10)}.zip`;
      const path = api.isTauri
        ? await save({
            defaultPath,
            title: "Export ClipCatch backup",
            filters: [{ name: "ClipCatch backup", extensions: ["zip"] }],
          })
        : defaultPath;
      if (!path) return;
      const stats = await api.exportBackup(path, password);
      setBackupNote(
        `Encrypted backup: ${stats.clips} clips and ${stats.mediaFiles} media files (${formatBytes(stats.bytes)}).`,
      );
      toast(
        "success",
        "Encrypted backup created",
        `${stats.clips} clips · ${formatBytes(stats.bytes)} · ${basename(stats.path)}`,
      );
    } catch (error) {
      toast("error", "Export failed", api.errorMessage(error));
    } finally {
      setBackupBusy(null);
    }
  };

  const importArchive = async () => {
    setBackupBusy("import");
    try {
      const selection = api.isTauri
        ? await open({
            multiple: false,
            title: "Import a ClipCatch backup",
            filters: [{ name: "ClipCatch backup", extensions: ["zip"] }],
          })
        : "ClipCatch-backup-demo.zip";
      if (typeof selection !== "string") return;
      const stats = await api.importBackup(selection, backupPassword.trim() || undefined);
      await refresh({ silent: true });
      setBackupNote(`Restored ${stats.clips} clips and ${stats.mediaFiles} media files.`);
      toast("success", "Backup restored", `${stats.clips} clips imported.`);
    } catch (error) {
      const message = api.errorMessage(error);
      if (message.toLowerCase().includes("encrypted")) {
        toast("error", "Password required", message);
      } else {
        toast("error", "Import failed", message);
      }
    } finally {
      setBackupBusy(null);
    }
  };

  return (
    <>
      <SettingsSection
        title="Secret Firewall"
        description="Runs in Rust before any network call. This is not a prompt instruction — secrets are removed from the payload."
      >
        <div className="space-y-2">
          {[
            {
              value: "block",
              title: "Block cloud AI for secrets",
              body: "Detected API keys, tokens, passwords, JWTs and private keys get local titles only. Nothing is sent.",
            },
            {
              value: "metadata_only",
              title: "Metadata-only AI titles",
              body: "Send only a redacted placeholder plus source app, category and content shape. The raw value stays local.",
            },
          ].map((option) => {
            const active = settings.secretCloudPolicy === option.value;
            return (
              <button
                key={option.value}
                type="button"
                onClick={() =>
                  void saveSettings(
                    { secretCloudPolicy: option.value },
                    { silent: true },
                  )
                }
                className={`flex w-full items-start gap-3 rounded-lg border p-3 text-left transition-colors ${
                  active
                    ? "border-line-strong bg-panel-3"
                    : "border-line bg-panel-2 hover:border-line-strong"
                }`}
                aria-pressed={active}
              >
                <span
                  className={`mt-0.5 grid size-7 shrink-0 place-items-center rounded-md ${
                    active ? "bg-panel-3 text-fg" : "bg-panel-3 text-subtle"
                  }`}
                >
                  {option.value === "block" ? (
                    <ShieldCheck size={14} />
                  ) : (
                    <Cloud size={14} />
                  )}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-1.5 text-[12px] font-semibold">
                    {option.title}
                    {option.value === "block" ? (
                      <span className="rounded bg-panel-3 px-1 py-px text-[9px] font-medium text-muted">
                        Default
                      </span>
                    ) : null}
                  </span>
                  <span className="mt-0.5 block text-[10.5px] leading-[1.5] text-muted">
                    {option.body}
                  </span>
                </span>
                <span
                  className={`mt-1 grid size-4 shrink-0 place-items-center rounded-full border ${
                    active ? "border-brand bg-brand text-on-brand" : "border-line-strong"
                  }`}
                >
                  {active ? <Check size={10} strokeWidth={3} /> : null}
                </span>
              </button>
            );
          })}
        </div>
      </SettingsSection>

      <SettingsSection title="Password managers">
        <div className="rounded-lg border border-line bg-panel-2 px-3">
          <SettingRow
            title="Respect exclusion flags"
            description="Skip copies flagged by Windows as private or excluded from history and cloud sync."
          >
            <Switch
              label="Respect exclusion flags"
              checked={settings.respectPasswordManagers}
              onChange={(checked) =>
                void saveSettings({ respectPasswordManagers: checked }, { silent: true })
              }
            />
          </SettingRow>
          <SettingRow
            stack
            title="Excluded applications"
            description="Copies made in these apps are ignored entirely."
          >
            <div className="w-full">
              {settings.excludedApps.length > 0 ? (
                <div className="flex flex-wrap gap-1.5">
                  {settings.excludedApps.map((app) => (
                    <span
                      key={app}
                      className="inline-flex h-6 items-center gap-1 rounded-md border border-line bg-panel pl-2 pr-1 text-[10.5px] text-muted"
                    >
                      {app}
                      <button
                        type="button"
                        onClick={() => void removeExcludedApp(app)}
                        className="grid size-4 place-items-center rounded text-subtle transition-colors hover:bg-panel-3 hover:text-fg"
                        aria-label={`Remove ${app} from exclusions`}
                      >
                        <X size={9} />
                      </button>
                    </span>
                  ))}
                </div>
              ) : null}
              <input
                value={appDraft}
                onChange={(event) => setAppDraft(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter") {
                    event.preventDefault();
                    void addExcludedApp();
                  }
                }}
                placeholder="Add app, e.g. KeePassXC.exe"
                aria-label="Add excluded application"
                className="mt-2 h-8 w-full rounded-md border border-line bg-panel px-2.5 text-[11px] outline-none placeholder:text-subtle focus:border-brand"
              />
            </div>
          </SettingRow>
        </div>
      </SettingsSection>

      <SettingsSection title="Backup & restore">
        <div className="rounded-lg border border-line bg-panel-2 p-3">
          <div className="mb-3">
            <label
              htmlFor="backup-password"
              className="mb-1 flex items-center gap-1.5 text-[10.5px] font-medium text-subtle"
            >
              <Lock size={11} />
              Backup password
            </label>
            <div className="flex h-8 items-center gap-2 rounded-lg border border-line bg-panel px-2 focus-within:border-brand">
              <input
                id="backup-password"
                type={showBackupPassword ? "text" : "password"}
                value={backupPassword}
                onChange={(event) => setBackupPassword(event.target.value)}
                autoComplete="new-password"
                maxLength={128}
                placeholder="At least 8 characters"
                className="min-w-0 flex-1 bg-transparent text-[11px] outline-none placeholder:text-subtle"
              />
              <button
                type="button"
                onClick={() => setShowBackupPassword((value) => !value)}
                className="grid size-5 place-items-center rounded text-subtle transition-colors hover:bg-panel-3 hover:text-fg"
                aria-label={showBackupPassword ? "Hide backup password" : "Show backup password"}
              >
                {showBackupPassword ? <EyeOff size={11} /> : <Eye size={11} />}
              </button>
            </div>
            <p className="mt-1 text-[9.5px] leading-[1.5] text-subtle">
              Exports are AES-256 encrypted with this password. It is required to export and
              cannot be recovered. Your Gemini API key is never included.
            </p>
          </div>
          <div className="flex items-center gap-2 border-t border-line pt-3">
            <Database size={15} className="text-brand" />
            <p className="min-w-0 flex-1 text-[11.5px] text-muted">
              A ZIP with a manifest, clip rows and media.
            </p>
            <button
              type="button"
              disabled={backupBusy !== null}
              onClick={() => void exportArchive()}
              className="flex h-8 items-center gap-1.5 rounded-lg border border-line px-2.5 text-[10.5px] font-medium text-muted transition-colors hover:border-line-strong hover:text-fg disabled:opacity-50"
            >
              {backupBusy === "export" ? (
                <Loader2 size={11} className="animate-spin" />
              ) : (
                <ArrowDownToLine size={11} />
              )}
              Export
            </button>
            <button
              type="button"
              disabled={backupBusy !== null}
              onClick={() => void importArchive()}
              className="flex h-8 items-center gap-1.5 rounded-lg border border-line px-2.5 text-[10.5px] font-medium text-muted transition-colors hover:border-line-strong hover:text-fg disabled:opacity-50"
            >
              {backupBusy === "import" ? (
                <Loader2 size={11} className="animate-spin" />
              ) : (
                <ArrowUpFromLine size={11} />
              )}
              Import
            </button>
          </div>
          {backupNote ? (
            <p className="mt-2 border-t border-line pt-2 text-[10px] text-subtle">
              {backupNote}
            </p>
          ) : null}
        </div>
      </SettingsSection>

      <SettingsSection title="Danger zone">
        <div className="rounded-lg border border-danger/25 bg-danger/[0.03] p-3">
          <div className="flex items-center gap-3">
            <div className="min-w-0 flex-1">
              <p className="text-[11.5px] font-medium">Clear unpinned clips</p>
              <p className="mt-0.5 text-[10.5px] leading-[1.5] text-muted">
                Pinned clips and your Gemini key are kept.
              </p>
            </div>
            <ConfirmAction
              label="Clear unpinned"
              confirmLabel="Delete unpinned"
              onConfirm={() => void clearUnpinned()}
            />
          </div>
          <div className="mt-3 flex items-center gap-3 border-t border-danger/15 pt-3">
            <div className="min-w-0 flex-1">
              <p className="text-[11.5px] font-medium">Clear everything</p>
              <p className="mt-0.5 text-[10.5px] leading-[1.5] text-muted">
                Deletes every clip including pinned items and all stored media. This cannot be undone.
              </p>
            </div>
            <ConfirmAction
              label="Clear all"
              confirmLabel="Delete everything"
              onConfirm={() => void clearAll()}
            />
          </div>
          <p className="mt-2 flex items-center gap-1.5 text-[9.5px] text-subtle">
            <TriangleAlert size={10} />
            An exported backup is the only way back after clearing.
          </p>
        </div>
      </SettingsSection>
    </>
  );
}

function AboutTab() {
  const settings = useAppStore((state) => state.settings)!;
  const toast = useAppStore((state) => state.toast);

  const openStorage = async () => {
    try {
      await api.openStorageFolder();
    } catch (error) {
      toast("error", "Could not open the folder", api.errorMessage(error));
    }
  };

  return (
    <>
      <div className="mb-6 flex items-start gap-4 rounded-lg border border-line bg-panel-2 p-4">
        <Logo size={44} />
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <h3 className="text-[15px] font-semibold">ClipCatch</h3>
            <span className="rounded border border-line px-1.5 py-px font-mono text-[9px] text-subtle">
              v{settings.version}
            </span>
          </div>
          <p className="mt-1 max-w-[440px] text-[11.5px] leading-[1.6] text-muted">
            A persistent, local-first clipboard manager for Windows. Native capture, two-tier
            auto-titling, full-text search and a keyboard-first quick overlay — with a Secret
            Firewall between your credentials and the cloud.
          </p>
        </div>
      </div>

      <SettingsSection title="Updates">
        <UpdatesCard />
      </SettingsSection>

      <SettingsSection title="Environment">
        <div className="rounded-lg border border-line bg-panel-2 px-3">
          <SettingRow stack title="Stack" description="Native Win32 clipboard listener with zero polling.">
            <span className="font-mono text-[10.5px] text-muted">Tauri v2 · Rust · SQLite FTS5</span>
          </SettingRow>
          <SettingRow
            title="Local library"
            description={`${basename(settings.dbPath)} · WAL mode · checkpointed on exit.`}
          >
            <button
              type="button"
              onClick={() => void openStorage()}
              className="flex h-7 items-center gap-1.5 rounded-md border border-line bg-panel px-2 text-[10.5px] font-medium text-muted transition-colors hover:border-line-strong hover:text-fg"
            >
              <FolderOpen size={11} />
              Open folder
            </button>
          </SettingRow>
        </div>
      </SettingsSection>

      <SettingsSection title="Keyboard">
        <div className="rounded-lg border border-line bg-panel-2 px-3 py-2">
          {[
            { label: "Search clips", keys: ["Ctrl", "K"] },
            { label: "Open Quick Access", keys: parseShortcutParts(settings.overlayShortcut) },
            { label: "Open settings", keys: ["Ctrl", ","] },
            { label: "Copy selected clip", keys: ["Enter"] },
            { label: "Move selection", keys: ["↑", "↓"] },
            { label: "Paste from overlay", keys: ["↵"] },
            { label: "Copy from overlay", keys: ["Shift", "↵"] },
          ].map((entry, index) => (
            <div
              key={entry.label}
              className={`flex items-center justify-between py-1.5 ${
                index > 0 ? "border-t border-line" : ""
              }`}
            >
              <span className="flex items-center gap-1.5 text-[11px] text-muted">
                <Keyboard size={11} className="text-subtle" />
                {entry.label}
              </span>
              <Keys parts={entry.keys} />
            </div>
          ))}
        </div>
      </SettingsSection>

      <SettingsSection title="Privacy">
        <div className="flex items-start gap-2.5 rounded-lg border border-line bg-panel-2 p-3">
          <ShieldCheck size={15} className="mt-px shrink-0 text-muted" />
          <p className="text-[10.5px] leading-[1.6] text-muted">
            ClipCatch stores everything on this machine. The only network requests are Gemini
            title calls when you enable AI and add a key. The Secret Firewall strips credentials
            in Rust before those requests are built. Backups never contain your API key.
          </p>
        </div>
      </SettingsSection>
    </>
  );
}

function UpdatesCard() {
  const updateInfo = useAppStore((state) => state.updateInfo);
  const updateChecking = useAppStore((state) => state.updateChecking);
  const updateInstalling = useAppStore((state) => state.updateInstalling);
  const updateProgress = useAppStore((state) => state.updateProgress);
  const updateError = useAppStore((state) => state.updateError);
  const updateCheckedAt = useAppStore((state) => state.updateCheckedAt);
  const checkForUpdates = useAppStore((state) => state.checkForUpdates);
  const installUpdate = useAppStore((state) => state.installUpdate);
  const checkedOnOpen = useRef(false);

  useEffect(() => {
    if (!api.isTauri || checkedOnOpen.current || updateInfo || updateCheckedAt) return;
    checkedOnOpen.current = true;
    if (!updateChecking) void checkForUpdates({ silent: true });
  }, [updateInfo, updateChecking, updateCheckedAt, checkForUpdates]);

  const percent =
    updateProgress && updateProgress.total
      ? Math.min(
          100,
          Math.round((updateProgress.downloaded / updateProgress.total) * 100),
        )
      : null;
  const downloadFinished = updateProgress?.finished ?? false;

  return (
    <div className="rounded-lg border border-line bg-panel-2 p-3.5">
      {updateInfo ? (
        <div className="flex items-start gap-3">
          <span className="grid size-8 shrink-0 place-items-center rounded-md border border-line bg-panel text-brand">
            <ArrowDownToLine size={15} strokeWidth={1.8} />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-[12px] font-medium">
              ClipCatch {updateInfo.version} is ready
            </p>
            <p className="mt-0.5 text-[10.5px] leading-[1.55] text-muted">
              You're on v{updateInfo.currentVersion}. The signed update downloads from
              GitHub and ClipCatch restarts to finish installing.
            </p>
            {updateInfo.notes ? (
              <p className="scrollarea mt-2 max-h-20 overflow-y-auto whitespace-pre-line rounded-md border border-line bg-panel px-2.5 py-1.5 text-[10px] leading-[1.55] text-muted">
                {updateInfo.notes}
              </p>
            ) : null}
            {updateInstalling ? (
              <div className="mt-2.5">
                <div className="h-1 overflow-hidden rounded-full bg-panel-3">
                  <div
                    className={`h-full rounded-full bg-brand transition-[width] duration-200 ${
                      percent == null ? "w-1/3 animate-pulse" : ""
                    }`}
                    style={percent == null ? undefined : { width: `${percent}%` }}
                  />
                </div>
                <p className="mt-1.5 text-[10px] text-subtle">
                  {downloadFinished
                    ? "Installing update…"
                    : percent == null
                      ? "Downloading update…"
                      : `Downloading ${percent}%`}
                  {updateProgress?.total
                    ? ` · ${formatBytes(updateProgress.total)}`
                    : ""}
                </p>
              </div>
            ) : null}
            {updateError ? (
              <p className="mt-2 flex items-start gap-1.5 text-[10px] leading-[1.5] text-danger">
                <TriangleAlert size={11} className="mt-px shrink-0" />
                {updateError}
              </p>
            ) : null}
          </div>
          <button
            type="button"
            onClick={() => void installUpdate()}
            disabled={updateInstalling}
            className="flex h-8 shrink-0 items-center gap-1.5 rounded-md bg-brand px-3 text-[11px] font-medium text-on-brand transition-opacity hover:opacity-90"
          >
            {updateInstalling ? (
              <Loader2 size={13} className="animate-spin" />
            ) : (
              <ArrowDownToLine size={13} />
            )}
            {updateInstalling ? "Updating" : "Update now"}
          </button>
        </div>
      ) : (
        <div className="flex items-start gap-3">
          <span className="grid size-8 shrink-0 place-items-center rounded-md border border-line bg-panel text-muted">
            {updateChecking ? (
              <Loader2 size={15} className="animate-spin" />
            ) : updateCheckedAt ? (
              <Check size={15} className="text-brand" />
            ) : (
              <RefreshCw size={14} strokeWidth={1.8} />
            )}
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-[12px] font-medium">
              {updateChecking
                ? "Checking for updates"
                : updateCheckedAt
                  ? "You're on the latest version"
                  : "Check for updates"}
            </p>
            <p className="mt-0.5 text-[10.5px] leading-[1.55] text-muted">
              {api.isTauri
                ? "ClipCatch checks GitHub Releases at launch. Every update is signed and verified before it installs."
                : "In-app updates work in the installed Windows app. The browser preview can't download installers."}
            </p>
            {updateError ? (
              <p className="mt-2 flex items-start gap-1.5 text-[10px] leading-[1.5] text-danger">
                <TriangleAlert size={11} className="mt-px shrink-0" />
                {updateError}
              </p>
            ) : null}
          </div>
          <button
            type="button"
            onClick={() => void checkForUpdates()}
            disabled={updateChecking}
            className="flex h-8 shrink-0 items-center gap-1.5 rounded-md border border-line bg-panel px-3 text-[11px] font-medium text-muted transition-colors hover:border-line-strong hover:text-fg"
          >
            <RefreshCw size={12} className={updateChecking ? "animate-spin" : ""} />
            {updateChecking ? "Checking" : "Check now"}
          </button>
        </div>
      )}
    </div>
  );
}

function normalizeShortcutKey(event: KeyboardEvent): string | null {
  const code = event.code;
  if (code.startsWith("Key")) return code.slice(3);
  if (code.startsWith("Digit")) return code.slice(5);
  if (/^F([1-9]|1[0-9]|2[0-4])$/.test(code)) return code;
  const named: Record<string, string> = {
    Space: "Space",
    Enter: "Enter",
    Tab: "Tab",
    Backquote: "`",
    Minus: "-",
    Equal: "=",
    BracketLeft: "[",
    BracketRight: "]",
    Backslash: "\\",
    Semicolon: ";",
    Quote: "'",
    Comma: ",",
    Period: ".",
    Slash: "/",
    ArrowUp: "Up",
    ArrowDown: "Down",
    ArrowLeft: "Left",
    ArrowRight: "Right",
    Home: "Home",
    End: "End",
    PageUp: "PageUp",
    PageDown: "PageDown",
    Insert: "Insert",
    Delete: "Delete",
  };
  return named[code] ?? null;
}
