(async () => {
  try {
    const settings = await window.__TAURI_INTERNALS__.invoke("save_settings", {
      patch: { retentionDays: 0, theme: "dark" },
    });
    return { ok: true, retentionDays: settings.retentionDays, theme: settings.theme };
  } catch (error) {
    return { ok: false, error: String(error) };
  }
})()
