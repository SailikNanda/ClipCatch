(() => ({
  rows: [...document.querySelectorAll('[role="option"]')].map((row) =>
    row.innerText.replace(/\s+/g, " ").slice(0, 80),
  ),
  header: document.querySelector("main h2")?.innerText ?? null,
  body: document.querySelector("main")?.innerText.replace(/\s+/g, " ").slice(0, 220),
}))()
