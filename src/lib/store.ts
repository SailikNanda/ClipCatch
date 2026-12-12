import { create } from "zustand";
import * as api from "./api";
import { errorMessage } from "./api";
import type {
  AppSettings,
  ClipDetail,
  ClipItem,
  Collection,
  Facets,
  SettingsPatch,
} from "./types";
import {
  checkForUpdate,
  installAvailableUpdate,
  type UpdateInfo,
  type UpdateProgress,
} from "./updater";

export type SettingsTab = "general" | "ai" | "privacy" | "about";
export type ToastTone = "success" | "error" | "info";

export interface ToastItem {
  id: number;
  tone: ToastTone;
  title: string;
  message?: string;
}

interface AppStore {
  booted: boolean;
  bootError: string | null;
  clips: ClipItem[];
  facets: Facets | null;
  settings: AppSettings | null;
  loadingList: boolean;
  loadingMore: boolean;
  hasMore: boolean;
  query: string;
  collection: Collection;
  sourceApp: string | null;
  tag: string | null;
  selectedId: number | null;
  detail: ClipDetail | null;
  detailLoading: boolean;
  settingsOpen: boolean;
  settingsTab: SettingsTab;
  updateInfo: UpdateInfo | null;
  updateChecking: boolean;
  updateInstalling: boolean;
  updateProgress: UpdateProgress | null;
  updateError: string | null;
  updateCheckedAt: number | null;
  paused: boolean;
  focusPulse: number;
  overlayPulse: number;
  toasts: ToastItem[];
  pageSize: number;
  detailEnabled: boolean;
  bootstrap: (options?: { pageSize?: number; loadDetail?: boolean }) => Promise<void>;
  refresh: (options?: { silent?: boolean }) => Promise<boolean>;
  loadMore: () => Promise<void>;
  setQuery: (query: string) => Promise<boolean>;
  waitForSearch: () => Promise<boolean>;
  setCollection: (collection: Collection) => void;
  setSourceApp: (sourceApp: string | null) => void;
  setTag: (tag: string | null) => void;
  clearFilters: () => void;
  select: (id: number | null) => Promise<void>;
  preselect: (id: number | null) => void;
  reloadDetail: () => Promise<void>;
  openSettings: (tab?: SettingsTab) => void;
  closeSettings: () => void;
  setSettingsTab: (tab: SettingsTab) => void;
  checkForUpdates: (options?: { silent?: boolean }) => Promise<void>;
  installUpdate: () => Promise<void>;
  applySettings: (settings: AppSettings) => void;
  completeOnboarding: (storageRoot: string | null) => Promise<boolean>;
  saveSettings: (patch: SettingsPatch, options?: { silent?: boolean }) => Promise<boolean>;
  saveAiKey: (key: string) => Promise<boolean>;
  removeAiKey: () => Promise<boolean>;
  fetchModels: () => Promise<boolean>;
  togglePause: () => Promise<void>;
  togglePin: (id: number) => Promise<void>;
  renameClip: (id: number, title: string) => Promise<void>;
  setTags: (id: number, tags: string[]) => Promise<void>;
  regenerate: (id: number) => Promise<void>;
  copy: (id: number, options?: { quiet?: boolean }) => Promise<void>;
  paste: (id: number) => Promise<void>;
  removeClip: (id: number) => Promise<void>;
  clearUnpinned: () => Promise<number>;
  clearAll: () => Promise<number>;
  toast: (tone: ToastTone, title: string, message?: string) => void;
  dismissToast: (id: number) => void;
}

let refreshToken = 0;
let detailToken = 0;
let toastId = 0;
let eventsBound = false;
let refreshTimer: ReturnType<typeof setTimeout> | null = null;
let pendingRefresh: Promise<boolean> | null = null;
let lastRefreshFailed = false;

function applyTheme(settings: AppSettings) {
  const resolved =
    settings.theme === "system"
      ? window.matchMedia("(prefers-color-scheme: light)").matches
        ? "light"
        : "dark"
      : settings.theme === "dark"
        ? "dark"
        : "light";
  document.documentElement.dataset.theme = resolved;
  const themeMeta = document.querySelector('meta[name="theme-color"]');
  if (themeMeta) {
    themeMeta.setAttribute("content", resolved === "light" ? "#FFFFFF" : "#111113");
  }
}

function scheduleRefresh(get: () => AppStore) {
  if (refreshTimer) clearTimeout(refreshTimer);
  refreshTimer = setTimeout(() => {
    refreshTimer = null;
    void get().refresh({ silent: true });
  }, 90);
}

const EMPTY_FACETS: Facets = {
  total: 0,
  pinned: 0,
  secrets: 0,
  today: 0,
  images: 0,
  code: 0,
  links: 0,
  sourceApps: [],
  tags: [],
};

export const useAppStore = create<AppStore>((set, get) => ({
  booted: false,
  bootError: null,
  clips: [],
  facets: null,
  settings: null,
  loadingList: true,
  loadingMore: false,
  hasMore: false,
  query: "",
  collection: "all",
  sourceApp: null,
  tag: null,
  selectedId: null,
  detail: null,
  detailLoading: false,
  settingsOpen: false,
  settingsTab: "general",
  updateInfo: null,
  updateChecking: false,
  updateInstalling: false,
  updateProgress: null,
  updateError: null,
  updateCheckedAt: null,
  paused: false,
  focusPulse: 0,
  overlayPulse: 0,
  toasts: [],
  pageSize: 120,
  detailEnabled: true,

  bootstrap: async (options) => {
    const pageSize = options?.pageSize ?? 120;
    const loadDetail = options?.loadDetail ?? true;
    set({ loadingList: true, bootError: null, pageSize, detailEnabled: loadDetail });
    try {
      const [settings, facets, clips] = await Promise.all([
        api.getSettings(),
        api.getFacets(),
        api.listClips({
          query: "",
          collection: "all",
          limit: pageSize,
          offset: 0,
        }),
      ]);
      applyTheme(settings);
      const first = clips[0]?.id ?? null;
      set({
        booted: true,
        settings,
        facets,
        clips,
        hasMore: clips.length === pageSize,
        loadingList: false,
        paused: settings.capturePaused,
        selectedId: first,
        detail: null,
      });
      if (first != null && loadDetail) void get().select(first);

      if (!eventsBound) {
        eventsBound = true;
        await bindEvents(get, set);
      }
    } catch (error) {
      set({
        booted: true,
        bootError: errorMessage(error),
        loadingList: false,
      });
    }
  },

  refresh: (options) => {
    const run = (async () => {
      const { query, collection, sourceApp, tag, pageSize, clips } = get();
      const token = ++refreshToken;
      if (!options?.silent) {
        set({ loadingList: true, bootError: null });
      }
      try {
        const [items, facets] = await Promise.all([
          api.listClips({
            query,
            collection,
            sourceApp,
            tag,
            limit: pageSize,
            offset: 0,
          }),
          api.getFacets(),
        ]);
        if (token !== refreshToken) return false;
        const selectedId = get().selectedId;
        const stillThere =
          selectedId != null && items.some((clip) => clip.id === selectedId);
        const nextSelection = stillThere ? selectedId : (items[0]?.id ?? null);
        lastRefreshFailed = false;
        set({
          clips: items,
          facets,
          loadingList: false,
          loadingMore: false,
          hasMore: items.length === pageSize,
          selectedId: nextSelection,
        });
        if (!stillThere && nextSelection != null) {
          if (get().detailEnabled) {
            void get().select(nextSelection);
          }
        } else if (stillThere && items.length === 0 && clips.length === 0) {
          set({ detail: null });
        }
        return true;
      } catch (error) {
        if (token !== refreshToken) return false;
        lastRefreshFailed = true;
        // This request is the current one, so it owns the loading state even
        // when it reports the failure with a toast rather than bootError.
        set({ loadingList: false });
        if (options?.silent) {
          get().toast("error", "Could not refresh", errorMessage(error));
        } else {
          set({ bootError: errorMessage(error) });
        }
        return false;
      }
    })();
    pendingRefresh = run;
    void run.finally(() => {
      if (pendingRefresh === run) pendingRefresh = null;
    });
    return run;
  },

  waitForSearch: async () => {
    const pending = pendingRefresh;
    if (pending) return pending;
    return !lastRefreshFailed;
  },

  loadMore: async () => {
    const { clips, hasMore, loadingMore, query, collection, sourceApp, tag, pageSize } =
      get();
    if (!hasMore || loadingMore) return;
    set({ loadingMore: true });
    try {
      const items = await api.listClips({
        query,
        collection,
        sourceApp,
        tag,
        limit: pageSize,
        offset: clips.length,
      });
      set((state) => ({
        clips: [...state.clips, ...items.filter((item) => !state.clips.some((clip) => clip.id === item.id))],
        loadingMore: false,
        hasMore: items.length === pageSize,
      }));
    } catch (error) {
      set({ loadingMore: false });
      get().toast("error", "Could not load more clips", errorMessage(error));
    }
  },

  setQuery: (query) => {
    set({ query });
    return get().refresh({ silent: true });
  },

  setCollection: (collection) => {
    set({ collection, sourceApp: null, tag: null });
    void get().refresh();
  },

  setSourceApp: (sourceApp) => {
    set({ sourceApp, tag: null, collection: "all" });
    void get().refresh();
  },

  setTag: (tag) => {
    set({ tag, sourceApp: null, collection: "all" });
    void get().refresh();
  },

  clearFilters: () => {
    set({ query: "", collection: "all", sourceApp: null, tag: null });
    void get().refresh();
  },

  select: async (id) => {
    set({ selectedId: id });
    if (id == null) {
      set({ detail: null, detailLoading: false });
      return;
    }
    if (!get().detailEnabled) {
      set({ detail: null, detailLoading: false });
      return;
    }
    const token = ++detailToken;
    const cached = get().detail;
    set({
      detailLoading: cached?.id !== id,
      detail: cached?.id === id ? cached : null,
    });
    try {
      const detail = await api.getClip(id);
      if (token !== detailToken || get().selectedId !== id) return;
      set({ detail, detailLoading: false });
    } catch (error) {
      if (token !== detailToken) return;
      set({ detailLoading: false });
      get().toast("error", "Could not open clip", errorMessage(error));
    }
  },

  reloadDetail: async () => {
    const id = get().selectedId;
    if (id != null && get().detailEnabled) await get().select(id);
  },

  preselect: (id) => set({ selectedId: id }),

  openSettings: (tab = "general") => set({ settingsOpen: true, settingsTab: tab }),
  closeSettings: () => set({ settingsOpen: false }),
  setSettingsTab: (settingsTab) => set({ settingsTab }),

  checkForUpdates: async (options) => {
    if (!api.isTauri) {
      if (!options?.silent) {
        get().toast(
          "info",
          "Updates are available in the installed app",
          "Download the Windows build from GitHub Releases to enable in-app updates.",
        );
      }
      return;
    }
    if (get().updateChecking || get().updateInstalling) return;
    if (options?.silent && get().updateCheckedAt) return;

    set({ updateChecking: true, updateError: null });
    try {
      const info = await checkForUpdate();
      set({
        updateChecking: false,
        updateInfo: info,
        updateCheckedAt: Date.now(),
      });
      if (info) {
        if (!options?.silent) {
          get().toast(
            "info",
            `ClipCatch ${info.version} is available`,
            "Open Settings > About to download and install it.",
          );
        } else {
          try {
            if (localStorage.getItem("clipcatch.update-notified") !== info.version) {
              localStorage.setItem("clipcatch.update-notified", info.version);
              get().toast(
                "info",
                `ClipCatch ${info.version} is available`,
                "Open Settings > About to download and install it.",
              );
            }
          } catch {
            // A locked-down webview may not expose localStorage; the sidebar
            // badge still announces the update.
          }
        }
      }
    } catch (error) {
      set({ updateChecking: false });
      if (!options?.silent) {
        set({ updateError: errorMessage(error) });
        get().toast("error", "Could not check for updates", errorMessage(error));
      }
    }
  },

  installUpdate: async () => {
    if (!get().updateInfo || get().updateInstalling) return;

    set({
      updateInstalling: true,
      updateProgress: { downloaded: 0, total: null, finished: false },
      updateError: null,
    });
    try {
      await installAvailableUpdate((progress) => {
        set({ updateProgress: progress });
      });
      set({ updateInstalling: false, updateProgress: null });
    } catch (error) {
      set({
        updateInstalling: false,
        updateProgress: null,
        updateError: errorMessage(error),
      });
      get().toast("error", "Update failed", errorMessage(error));
    }
  },

  applySettings: (settings) => {
    applyTheme(settings);
    set({ settings, paused: settings.capturePaused });
  },

  completeOnboarding: async (storageRoot) => {
    try {
      const settings = await api.completeOnboarding(storageRoot);
      applyTheme(settings);
      set({ settings, paused: settings.capturePaused });
      await get().refresh({ silent: true });
      return true;
    } catch (error) {
      get().toast("error", "Could not finish setup", errorMessage(error));
      return false;
    }
  },

  saveSettings: async (patch, options) => {
    try {
      const settings = await api.saveSettings(patch);
      applyTheme(settings);
      set({ settings, paused: settings.capturePaused });
      if (!options?.silent) get().toast("success", "Settings saved");
      return true;
    } catch (error) {
      get().toast("error", "Could not save settings", errorMessage(error));
      return false;
    }
  },

  saveAiKey: async (key) => {
    try {
      const settings = await api.saveAiApiKey(key);
      applyTheme(settings);
      set({ settings });
      get().toast("success", "Gemini connected", "The API key is stored in Windows Credential Manager.");
      return true;
    } catch (error) {
      get().toast("error", "Could not connect Gemini", errorMessage(error));
      return false;
    }
  },

  removeAiKey: async () => {
    try {
      const settings = await api.deleteAiApiKey();
      set({ settings });
      get().toast("info", "Gemini key removed");
      return true;
    } catch (error) {
      get().toast("error", "Could not remove the key", errorMessage(error));
      return false;
    }
  },

  fetchModels: async () => {
    try {
      const models = await api.fetchAiModels();
      const settings = get().settings;
      if (settings) {
        set({
          settings: {
            ...settings,
            aiModels: models,
            aiModel: models.some((model) => model.id === settings.aiModel)
              ? settings.aiModel
              : (models[0]?.id ?? settings.aiModel),
            aiFallbackModel: models.some((model) => model.id === settings.aiFallbackModel)
              ? settings.aiFallbackModel
              : (models[1]?.id ?? models[0]?.id ?? settings.aiFallbackModel),
          },
        });
      }
      get().toast("success", `Found ${models.length} Gemini models`);
      return true;
    } catch (error) {
      get().toast("error", "Could not fetch models", errorMessage(error));
      return false;
    }
  },

  togglePause: async () => {
    const next = !get().paused;
    try {
      const paused = await api.setCapturePaused(next);
      set((state) => ({
        paused,
        settings: state.settings ? { ...state.settings, capturePaused: paused } : null,
      }));
      get().toast(
        "info",
        paused ? "Capture paused" : "Capture resumed",
        paused ? "New copies are ignored until you resume." : "Listening for clipboard changes again.",
      );
    } catch (error) {
      get().toast("error", "Could not change capture state", errorMessage(error));
    }
  },

  togglePin: async (id) => {
    const clip = get().clips.find((entry) => entry.id === id);
    const next = !(clip?.isPinned ?? false);
    try {
      const item = await api.updateClip({ id, pinned: next });
      set((state) => ({
        clips: state.clips.map((entry) => (entry.id === id ? { ...entry, ...item } : entry)),
        detail:
          state.detail?.id === id ? { ...state.detail, ...item } : state.detail,
        facets: state.facets
          ? {
              ...state.facets,
              pinned: Math.max(0, state.facets.pinned + (next ? 1 : -1)),
            }
          : state.facets,
      }));
      get().toast("success", next ? "Clip pinned" : "Clip unpinned");
    } catch (error) {
      get().toast("error", "Could not update the clip", errorMessage(error));
    }
  },

  renameClip: async (id, title) => {
    const trimmed = title.trim();
    if (!trimmed) return;
    try {
      const item = await api.updateClip({ id, title: trimmed });
      set((state) => ({
        clips: state.clips.map((entry) => (entry.id === id ? { ...entry, ...item } : entry)),
        detail: state.detail?.id === id ? { ...state.detail, ...item } : state.detail,
      }));
      get().toast("success", "Title updated");
    } catch (error) {
      get().toast("error", "Could not rename the clip", errorMessage(error));
    }
  },

  setTags: async (id, tags) => {
    try {
      const item = await api.updateClip({ id, tags });
      set((state) => ({
        clips: state.clips.map((entry) => (entry.id === id ? { ...entry, ...item } : entry)),
        detail: state.detail?.id === id ? { ...state.detail, ...item } : state.detail,
      }));
    } catch (error) {
      get().toast("error", "Could not update tags", errorMessage(error));
    }
  },

  regenerate: async (id) => {
    const clip = get().clips.find((entry) => entry.id === id);
    if (clip?.isSecret && get().settings?.secretCloudPolicy === "block") {
      get().toast(
        "info",
        "Secret Firewall blocked this clip",
        "Credentials never leave your device in Block mode.",
      );
      return;
    }
    try {
      const item = await api.regenerateTitle(id);
      set((state) => ({
        clips: state.clips.map((entry) => (entry.id === id ? { ...entry, ...item } : entry)),
        detail: state.detail?.id === id ? { ...state.detail, ...item } : state.detail,
      }));
      get().toast("success", "Gemini title ready");
    } catch (error) {
      get().toast("error", "Could not generate a title", errorMessage(error));
    }
  },

  copy: async (id, options) => {
    try {
      await api.copyClip(id);
      const now = Date.now();
      set((state) => ({
        clips: state.clips.map((entry) =>
          entry.id === id
            ? { ...entry, copyCount: entry.copyCount + 1, lastCopiedAt: now }
            : entry,
        ),
        detail:
          state.detail?.id === id
            ? { ...state.detail, copyCount: state.detail.copyCount + 1, lastCopiedAt: now }
            : state.detail,
      }));
      if (!options?.quiet) get().toast("success", "Copied to clipboard");
    } catch (error) {
      get().toast("error", "Could not copy the clip", errorMessage(error));
    }
  },

  paste: async (id) => {
    try {
      await api.pasteClip(id);
    } catch (error) {
      get().toast("error", "Could not paste the clip", errorMessage(error));
    }
  },

  removeClip: async (id) => {
    try {
      await api.deleteClip(id);
      set((state) => {
        const clips = state.clips.filter((clip) => clip.id !== id);
        const nextId = state.selectedId === id ? (clips[0]?.id ?? null) : state.selectedId;
        return {
          clips,
          detail: state.detail?.id === id ? null : state.detail,
          selectedId: nextId,
        };
      });
      void get().refresh({ silent: true });
      const next = get().selectedId;
      if (next != null && get().detailEnabled) void get().select(next);
      get().toast("success", "Clip deleted");
    } catch (error) {
      get().toast("error", "Could not delete the clip", errorMessage(error));
    }
  },

  clearUnpinned: async () => {
    try {
      const count = await api.clearUnpinned();
      await get().refresh({ silent: true });
      get().toast("success", `${count} unpinned clip${count === 1 ? "" : "s"} deleted`);
      return count;
    } catch (error) {
      get().toast("error", "Could not clear clips", errorMessage(error));
      return 0;
    }
  },

  clearAll: async () => {
    try {
      const count = await api.clearAll();
      set({ clips: [], detail: null, selectedId: null, facets: EMPTY_FACETS });
      get().toast("success", `Clip history cleared (${count})`);
      return count;
    } catch (error) {
      get().toast("error", "Could not clear history", errorMessage(error));
      return 0;
    }
  },

  toast: (tone, title, message) => {
    const id = ++toastId;
    set((state) => ({ toasts: [...state.toasts, { id, tone, title, message }].slice(-4) }));
    window.setTimeout(() => get().dismissToast(id), 4800);
  },

  dismissToast: (id) => {
    set((state) => ({ toasts: state.toasts.filter((toast) => toast.id !== id) }));
  },
}));

async function bindEvents(
  get: () => AppStore,
  set: (partial: Partial<AppStore> | ((state: AppStore) => Partial<AppStore>)) => void,
) {
  await api.onEvent<ClipItem>("clip-added", () => scheduleRefresh(get));
  await api.onEvent<{ id: number }>("clip-touched", ({ id }) => {
    if (get().selectedId === id && get().detailEnabled) void get().reloadDetail();
    scheduleRefresh(get);
  });
  await api.onEvent<ClipItem>("clip-updated", (item) => {
    set((state) => ({
      clips: state.clips.map((clip) => (clip.id === item.id ? { ...clip, ...item } : clip)),
      detail:
        state.detail?.id === item.id ? { ...state.detail, ...item } : state.detail,
    }));
    scheduleRefresh(get);
  });
  await api.onEvent<{ id: number }>("clip-removed", ({ id }) => {
    set((state) => {
      const clips = state.clips.filter((clip) => clip.id !== id);
      return {
        clips,
        selectedId: state.selectedId === id ? (clips[0]?.id ?? null) : state.selectedId,
        detail: state.detail?.id === id ? null : state.detail,
      };
    });
    const next = get().selectedId;
    if (next != null && get().detailEnabled) void get().select(next);
    scheduleRefresh(get);
  });
  await api.onEvent<{ count: number }>("clips-cleared", () => scheduleRefresh(get));
  await api.onEvent<{ count: number }>("clips-imported", () => scheduleRefresh(get));
  await api.onEvent<boolean>("capture-paused", (paused) => {
    set((state) => ({
      paused,
      settings: state.settings ? { ...state.settings, capturePaused: paused } : null,
    }));
  });
  await api.onEvent<AppSettings>("settings-updated", (settings) => {
    applyTheme(settings);
    set({ settings, paused: settings.capturePaused });
  });
  await api.onEvent<unknown>("open-settings", () => {
    set({ settingsOpen: true, settingsTab: "general" });
  });
  await api.onEvent<unknown>("paste-failed", () => {
    get().toast(
      "info",
      "Clip is on your clipboard",
      "ClipCatch could not focus the previous app. Press Ctrl+V to paste it.",
    );
  });
  await api.onEvent<unknown>("main-opened", () => {
    set((state) => ({ focusPulse: state.focusPulse + 1 }));
    scheduleRefresh(get);
  });
  await api.onEvent<unknown>("overlay-opened", () => {
    set((state) => ({
      overlayPulse: state.overlayPulse + 1,
      query: "",
      collection: "all",
      sourceApp: null,
      tag: null,
      selectedId: state.clips[0]?.id ?? null,
    }));
    scheduleRefresh(get);
  });
}
