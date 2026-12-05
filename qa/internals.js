(() => ({
  hasInternals: Boolean(window.__TAURI_INTERNALS__),
  keys: window.__TAURI_INTERNALS__ ? Object.keys(window.__TAURI_INTERNALS__) : [],
  invokeType: typeof window.__TAURI_INTERNALS__?.invoke,
  version: window.__TAURI_INTERNALS__?.metadata?.currentWindow?.label ?? null,
}))()
