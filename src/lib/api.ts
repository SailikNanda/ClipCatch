import { invoke } from "@tauri-apps/api/core";
import { listen, type UnlistenFn } from "@tauri-apps/api/event";
import type {
  AiModelInfo,
  AppSettings,
  BackupStats,
  ClipDetail,
  ClipItem,
  Facets,
  ListClipsParams,
  SettingsPatch,
} from "./types";
import * as mock from "./mock";

export const isTauri =
  typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;

export async function listClips(params: ListClipsParams): Promise<ClipItem[]> {
  if (!isTauri) return mock.listClips(params);
  return invoke<ClipItem[]>("list_clips", {
    query: params.query ?? null,
    collection: params.collection ?? null,
    sourceApp: params.sourceApp ?? null,
    tag: params.tag ?? null,
    pinnedOnly: params.pinnedOnly ?? false,
    limit: params.limit ?? 120,
    offset: params.offset ?? 0,
  });
}

export async function getClip(id: number): Promise<ClipDetail> {
  if (!isTauri) return mock.getClip(id);
  return invoke<ClipDetail>("get_clip", { id });
}

export async function getFacets(): Promise<Facets> {
  if (!isTauri) return mock.getFacets();
  return invoke<Facets>("get_facets");
}

export async function getSettings(): Promise<AppSettings> {
  if (!isTauri) return mock.getSettings();
  return invoke<AppSettings>("get_settings");
}

export async function completeOnboarding(
  storageRoot: string | null,
): Promise<AppSettings> {
  if (!isTauri) return mock.completeOnboarding(storageRoot);
  return invoke<AppSettings>("complete_onboarding", { storageRoot });
}

export async function saveSettings(patch: SettingsPatch): Promise<AppSettings> {
  if (!isTauri) return mock.saveSettings(patch);
  return invoke<AppSettings>("save_settings", { patch });
}

export async function saveAiApiKey(key: string): Promise<AppSettings> {
  if (!isTauri) return mock.saveAiApiKey(key);
  return invoke<AppSettings>("save_ai_api_key", { key });
}

export async function deleteAiApiKey(): Promise<AppSettings> {
  if (!isTauri) return mock.deleteAiApiKey();
  return invoke<AppSettings>("delete_ai_api_key");
}

export async function fetchAiModels(): Promise<AiModelInfo[]> {
  if (!isTauri) return mock.fetchAiModels();
  return invoke<AiModelInfo[]>("fetch_ai_models");
}

export async function regenerateTitle(id: number): Promise<ClipItem> {
  if (!isTauri) return mock.regenerateTitle(id);
  return invoke<ClipItem>("regenerate_title", { id });
}

export async function updateClip(payload: {
  id: number;
  title?: string | null;
  tags?: string[] | null;
  pinned?: boolean | null;
}): Promise<ClipItem> {
  if (!isTauri)
    return mock.updateClip({
      id: payload.id,
      title: payload.title,
      tags: payload.tags,
      pinned: payload.pinned,
    });
  return invoke<ClipItem>("update_clip", {
    id: payload.id,
    title: payload.title ?? null,
    tags: payload.tags ?? null,
    pinned: payload.pinned ?? null,
  });
}

export async function deleteClip(id: number): Promise<boolean> {
  if (!isTauri) return mock.deleteClip(id);
  return invoke<boolean>("delete_clip", { id });
}

export async function clearUnpinned(): Promise<number> {
  if (!isTauri) return mock.clearUnpinned();
  return invoke<number>("clear_unpinned");
}

export async function clearAll(): Promise<number> {
  if (!isTauri) return mock.clearAll();
  return invoke<number>("clear_all");
}

export async function setCapturePaused(paused: boolean): Promise<boolean> {
  if (!isTauri) return mock.setCapturePaused(paused);
  return invoke<boolean>("set_capture_paused", { paused });
}

export async function copyClip(id: number): Promise<void> {
  if (!isTauri) return mock.copyClip(id);
  return invoke("copy_clip", { id });
}

export async function pasteClip(id: number): Promise<void> {
  if (!isTauri) return mock.pasteClip(id);
  return invoke("paste_clip", { id });
}

export async function hideOverlay(): Promise<void> {
  if (!isTauri) return;
  return invoke("hide_overlay");
}

export async function showMainWindow(): Promise<void> {
  if (!isTauri) return;
  return invoke("show_main_window");
}

export async function openQuickAccess(): Promise<void> {
  if (!isTauri) return;
  return invoke("open_quick_access");
}

export async function openStorageFolder(): Promise<void> {
  if (!isTauri) return;
  return invoke("open_storage_folder");
}

export async function exportBackup(path: string, password?: string): Promise<BackupStats> {
  if (!isTauri) return mock.exportBackup(path, password);
  return invoke<BackupStats>("export_backup", { path, password: password ?? null });
}

export async function importBackup(path: string, password?: string): Promise<BackupStats> {
  if (!isTauri) return mock.importBackup(path, password);
  return invoke<BackupStats>("import_backup", { path, password: password ?? null });
}

export async function onEvent<T>(
  event: string,
  handler: (payload: T) => void,
): Promise<UnlistenFn> {
  if (!isTauri) return () => {};
  return listen<T>(event, (message) => handler(message.payload));
}

export function errorMessage(error: unknown): string {
  if (typeof error === "string") return error;
  if (error instanceof Error) return error.message;
  if (error && typeof error === "object" && "message" in error) {
    return String((error as { message: unknown }).message);
  }
  return "Something went wrong. Please try again.";
}
