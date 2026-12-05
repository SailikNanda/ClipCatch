(() => ({
  dialog: Boolean(document.querySelector('[role="dialog"]')),
  tabs: [...document.querySelectorAll('[role="dialog"] nav button')].map((entry) =>
    entry.innerText.replace(/\s+/g, " ").trim(),
  ),
  theme: document.documentElement.dataset.theme,
  title: document.querySelector('[role="dialog"] h2')?.innerText ?? null,
}))()
