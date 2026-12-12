import type { Update } from "@tauri-apps/plugin-updater";
import { isTauri } from "./api";

export interface UpdateInfo {
  version: string;
  currentVersion: string;
  date: string | null;
  notes: string | null;
}

export interface UpdateProgress {
  downloaded: number;
  total: number | null;
  finished: boolean;
}

let pendingUpdate: Update | null = null;

export function updateSupported(): boolean {
  return isTauri;
}

export async function checkForUpdate(): Promise<UpdateInfo | null> {
  if (!isTauri) {
    throw new Error("Updates are only available in the installed Windows app.");
  }

  const { check } = await import("@tauri-apps/plugin-updater");
  const update = await check({ timeout: 30_000 });

  if (pendingUpdate) {
    await pendingUpdate.close().catch(() => undefined);
    pendingUpdate = null;
  }

  if (!update) return null;
  pendingUpdate = update;

  return {
    version: update.version,
    currentVersion: update.currentVersion,
    date: update.date ?? null,
    notes: update.body?.trim() || null,
  };
}

export async function installAvailableUpdate(
  onProgress: (progress: UpdateProgress) => void,
): Promise<void> {
  const update = pendingUpdate;
  if (!isTauri || !update) {
    throw new Error("No update is ready to install.");
  }

  let downloaded = 0;
  let total: number | null = null;

  await update.downloadAndInstall(
    (event) => {
      switch (event.event) {
        case "Started":
          downloaded = 0;
          total = event.data.contentLength ?? null;
          onProgress({ downloaded, total, finished: false });
          break;
        case "Progress":
          downloaded += event.data.chunkLength;
          onProgress({ downloaded, total, finished: false });
          break;
        case "Finished":
          onProgress({ downloaded, total, finished: true });
          break;
      }
    },
    { timeout: 120_000, restartAfterInstall: true },
  );

  pendingUpdate = null;

  // Windows exits the app while the installer runs. The relaunch below covers
  // platforms that keep the process alive after installing the bundle.
  const { relaunch } = await import("@tauri-apps/plugin-process");
  await relaunch();
}
