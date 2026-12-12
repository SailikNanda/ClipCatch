import { useEffect, useRef } from "react";
import { TriangleAlert } from "lucide-react";
import { Toasts } from "../components/Toasts";
import { useAppStore, type SettingsTab } from "../lib/store";
import { Onboarding } from "../onboarding/Onboarding";
import { SettingsDialog } from "../settings/SettingsDialog";
import { ClipList } from "./ClipList";
import { Header } from "./Header";
import { Inspector } from "./Inspector";
import { Sidebar } from "./Sidebar";
import { StatusBar } from "./StatusBar";

let started = false;

export function Dashboard() {
  const bootstrap = useAppStore((state) => state.bootstrap);
  const booted = useAppStore((state) => state.booted);
  const bootError = useAppStore((state) => state.bootError);
  const settings = useAppStore((state) => state.settings);
  const openSettings = useAppStore((state) => state.openSettings);
  const checkForUpdates = useAppStore((state) => state.checkForUpdates);
  const qaOpened = useRef(false);

  useEffect(() => {
    if (started) return;
    started = true;
    void bootstrap();
  }, [bootstrap]);

  useEffect(() => {
    if (!booted || qaOpened.current) return;
    const requested = new URLSearchParams(window.location.search).get("settings");
    if (!requested) return;
    qaOpened.current = true;
    const tab: SettingsTab = ["general", "ai", "privacy", "about"].includes(requested)
      ? (requested as SettingsTab)
      : "general";
    openSettings(tab);
  }, [booted, openSettings]);

  useEffect(() => {
    if (!booted || !settings?.onboardingComplete) return;
    const timer = window.setTimeout(() => void checkForUpdates({ silent: true }), 4000);
    return () => window.clearTimeout(timer);
  }, [booted, settings?.onboardingComplete, checkForUpdates]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "/" || event.ctrlKey || event.metaKey || event.altKey) return;
      const target = event.target as HTMLElement | null;
      const tag = target?.tagName.toLowerCase();
      if (tag === "input" || tag === "textarea" || target?.isContentEditable) return;
      event.preventDefault();
      document.getElementById("clip-search")?.focus();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  if (booted && settings && !settings.onboardingComplete) {
    return <Onboarding />;
  }

  return (
    <div className="flex h-full flex-col overflow-hidden bg-canvas text-fg">
      <Header />
      {bootError && booted ? (
        <div className="flex shrink-0 items-center gap-2.5 border-b border-danger/25 bg-danger-soft px-4 py-2 text-[12px] text-danger">
          <TriangleAlert size={14} />
          <span className="min-w-0 flex-1 truncate">
            ClipCatch could not load your library: {bootError}
          </span>
          <button
            type="button"
            onClick={() => void bootstrap()}
            className="rounded-md border border-danger/40 px-2 py-0.5 text-[11px] font-medium transition-colors hover:bg-danger/10"
          >
            Retry
          </button>
        </div>
      ) : null}
      <div className="flex min-h-0 flex-1">
        <Sidebar />
        <main className="flex min-w-0 flex-1 flex-col border-r border-line">
          <ClipList />
        </main>
        <Inspector />
      </div>
      <StatusBar />
      <SettingsDialog />
      <Toasts />
    </div>
  );
}
