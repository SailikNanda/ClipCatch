(async () => {
  try {
    const path = `${window.__QA_TEMP__ || "."}\\clipcatch-qa-backup.zip`;
    const stats = await window.__TAURI_INTERNALS__.invoke("export_backup", {
      path,
      password: "clipcatch-qa-password",
    });
    return { ok: true, stats };
  } catch (error) {
    return { ok: false, error: String(error) };
  }
})()
