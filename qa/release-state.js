(() => ({
  href: location.href,
  label: window.__TAURI_INTERNALS__?.metadata?.currentWindow?.label ?? null,
  hasInvoke: typeof window.__TAURI_INTERNALS__?.invoke === "function",
  bodyClass: document.body.className,
  theme: document.documentElement.dataset.theme,
  rowCount: document.querySelectorAll('[role="option"]').length,
  header: document.querySelector("header")?.innerText.replace(/\s+/g, " ").trim() ?? null,
  footer: document.querySelector("footer")?.innerText.replace(/\s+/g, " ").trim() ?? null,
  title: document.title,
}))()
