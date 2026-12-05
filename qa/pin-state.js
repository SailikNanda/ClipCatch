(() => ({
  pinnedCount: (() => {
    const button = [...document.querySelectorAll("button")].find((entry) =>
      entry.innerText.trim().startsWith("Pinned"),
    );
    return button?.innerText.replace(/\s+/g, " ").trim() ?? null;
  })(),
  inspectorPin: [...document.querySelectorAll('button[aria-label="Unpin clip"]')].some(
    (entry) => !entry.closest('[role="option"]'),
  ),
  footer: document.querySelector("footer")?.innerText.replace(/\s+/g, " ").trim(),
}))()
