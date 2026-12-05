(async () => {
  try {
    const removed = await window.__TAURI_INTERNALS__.invoke("clear_unpinned");
    return { ok: true, removed };
  } catch (error) {
    return { ok: false, error: String(error) };
  }
})()
