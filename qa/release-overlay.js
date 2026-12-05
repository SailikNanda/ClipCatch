(async () => {
  try {
    await window.__TAURI_INTERNALS__.invoke("open_quick_access");
    return { ok: true };
  } catch (error) {
    return { ok: false, error: String(error) };
  }
})()
