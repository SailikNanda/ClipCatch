import { useState } from "react";
import { open } from "@tauri-apps/plugin-dialog";
import {
  ArrowRight,
  Database,
  FolderCog,
  FolderOpen,
  HardDrive,
  Info,
  Keyboard,
  Loader2,
  ShieldCheck,
} from "lucide-react";
import * as api from "../lib/api";
import { compactPath } from "../lib/format";
import { useAppStore } from "../lib/store";
import { Logo } from "../components/Logo";
import { Toasts } from "../components/Toasts";

const features = [
  {
    icon: HardDrive,
    title: "Local by default",
    body: "A SQLite database and media folder that live on this PC, under your control.",
  },
  {
    icon: ShieldCheck,
    title: "Secret Firewall",
    body: "Passwords, API keys and tokens are masked and blocked from cloud titling.",
  },
  {
    icon: Keyboard,
    title: "Alt+V anywhere",
    body: "Open Quick Access over any app and paste the right clip in one keystroke.",
  },
];

export function Onboarding() {
  const settings = useAppStore((state) => state.settings);
  const completeOnboarding = useAppStore((state) => state.completeOnboarding);
  const toast = useAppStore((state) => state.toast);
  const [selected, setSelected] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  if (!settings) return null;

  const path = selected ?? settings.storageRoot;
  const isRecommended = path === settings.storageRoot;

  const chooseFolder = async () => {
    if (!api.isTauri) {
      toast(
        "info",
        "Desktop only",
        "Folder picking is available in the installed ClipCatch app.",
      );
      return;
    }
    try {
      const selection = await open({
        directory: true,
        multiple: false,
        defaultPath: path,
        title: "Choose where ClipCatch saves your clips",
      });
      if (typeof selection === "string" && selection.trim()) {
        setSelected(selection);
      }
    } catch (error) {
      toast("error", "Could not open the folder picker", api.errorMessage(error));
    }
  };

  const submit = async () => {
    if (busy) return;
    setBusy(true);
    try {
      await completeOnboarding(path);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex h-full flex-col overflow-hidden bg-canvas text-fg">
      <header className="flex h-[56px] shrink-0 items-center justify-between border-b border-line bg-panel px-5">
        <div className="flex items-center gap-2.5">
          <Logo size={26} />
          <span className="text-[14.5px] font-semibold tracking-[-0.01em]">ClipCatch</span>
          <span className="text-[10.5px] text-subtle">Local</span>
        </div>
        <div className="flex items-center gap-1.5 text-[11px] text-subtle">
          <ShieldCheck size={12} />
          On-device by design
        </div>
      </header>

      <div className="grid min-h-0 flex-1 lg:grid-cols-[1.05fr_1fr]">
        <section className="hidden flex-col justify-center border-r border-line px-12 lg:flex xl:px-16">
          <p className="text-[11px] font-semibold text-muted">Welcome</p>
          <h1 className="mt-2.5 max-w-[430px] text-[32px] font-semibold leading-[1.1] tracking-[-0.025em]">
            Your clipboard,
            <br />
            kept close.
          </h1>
          <p className="mt-4 max-w-[410px] text-[12.5px] leading-[1.65] text-muted">
            ClipCatch keeps the things you copy within reach, without sending your
            history to a server. First, choose where your history should live.
          </p>

          <div className="mt-8 space-y-4">
            {features.map(({ icon: Icon, title, body }) => (
              <div key={title} className="flex gap-3">
                <span className="grid size-8 shrink-0 place-items-center rounded-md border border-line bg-panel-2 text-muted">
                  <Icon size={15} strokeWidth={1.8} />
                </span>
                <div className="min-w-0">
                  <p className="text-[12.5px] font-medium">{title}</p>
                  <p className="mt-0.5 max-w-[360px] text-[11.5px] leading-[1.5] text-muted">
                    {body}
                  </p>
                </div>
              </div>
            ))}
          </div>

          <div className="mt-10 flex items-center gap-2 text-[10.5px] text-subtle">
            <span className="size-1.5 rounded-full bg-emerald-500" />
            Windows 10/11 · v{settings.version}
          </div>
        </section>

        <section className="flex items-center justify-center px-6 py-8">
          <div className="w-full max-w-[430px]">
            <form
              onSubmit={(event) => {
                event.preventDefault();
                void submit();
              }}
              className="rounded-lg border border-line bg-panel p-5"
            >
              <div className="flex items-center gap-3">
                <span className="grid size-9 shrink-0 place-items-center rounded-md border border-line bg-panel-2 text-muted">
                  <FolderCog size={17} strokeWidth={1.8} />
                </span>
                <div className="min-w-0">
                  <h2 className="text-[14.5px] font-semibold">Choose where to save</h2>
                  <p className="mt-0.5 text-[11.5px] text-muted">
                    Database, images and backups live together.
                  </p>
                </div>
              </div>

              <div className="mt-5 rounded-md border border-line bg-panel-2 p-3">
                <div className="flex items-center justify-between gap-3">
                  <p className="text-[10.5px] font-medium text-subtle">Storage folder</p>
                  {isRecommended ? (
                    <span className="rounded border border-line bg-panel px-1.5 py-0.5 text-[9.5px] font-medium text-muted">
                      Recommended
                    </span>
                  ) : null}
                </div>
                <div className="mt-2 flex items-center gap-2.5">
                  <span className="grid size-7 shrink-0 place-items-center rounded-md border border-line bg-panel text-muted">
                    <FolderOpen size={13} strokeWidth={1.8} />
                  </span>
                  <p
                    className="min-w-0 flex-1 truncate font-mono text-[10.5px] text-fg"
                    title={path}
                  >
                    {compactPath(path, 3)}
                  </p>
                </div>
                <div className="mt-3 flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => void chooseFolder()}
                    className="flex h-8 items-center gap-1.5 rounded-md border border-line bg-panel px-2.5 text-[11px] font-medium text-muted transition-colors hover:border-line-strong hover:text-fg"
                  >
                    <FolderOpen size={12} />
                    Choose folder…
                  </button>
                  {!isRecommended ? (
                    <button
                      type="button"
                      onClick={() => setSelected(null)}
                      className="flex h-8 items-center rounded-md px-2 text-[11px] font-medium text-subtle transition-colors hover:text-fg"
                    >
                      Use recommended
                    </button>
                  ) : null}
                </div>
              </div>

              <div className="mt-3 flex items-start gap-2 rounded-md border border-line bg-panel-2 px-3 py-2.5 text-[11px] leading-[1.5] text-muted">
                <Info size={13} className="mt-0.5 shrink-0 text-subtle" />
                <span>
                  You can change this later in Settings. Existing clips move with the
                  folder.
                </span>
              </div>

              <button
                type="submit"
                disabled={busy}
                className="mt-5 flex h-9 w-full items-center justify-center gap-2 rounded-md bg-brand-strong text-[12px] font-medium text-on-brand transition-opacity hover:opacity-90 disabled:opacity-60"
              >
                {busy ? (
                  <>
                    <Loader2 size={14} className="animate-spin" />
                    Preparing your library…
                  </>
                ) : (
                  <>
                    Continue
                    <ArrowRight size={14} />
                  </>
                )}
              </button>

              <p className="mt-3 flex items-center justify-center gap-1.5 text-center text-[10.5px] text-subtle">
                <Database size={11} />
                Stored only on this device. Nothing syncs to the cloud.
              </p>
            </form>

            <p className="mt-4 text-center text-[10.5px] leading-relaxed text-subtle">
              Secrets are never sent to AI. You can connect Gemini later in Settings.
            </p>
          </div>
        </section>
      </div>

      <Toasts />
    </div>
  );
}
