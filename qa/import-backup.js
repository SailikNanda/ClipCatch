(async () => {
  try {
    const stats = await window.__TAURI_INTERNALS__.invoke("import_backup", {
      path: "S:\\ClipCatch\\qa\\backup-test.zip",
      password: "clipvault-qa-password",
    });
    return { ok: true, stats };
  } catch (error) {
    return { ok: false, error: String(error) };
  }
})()
