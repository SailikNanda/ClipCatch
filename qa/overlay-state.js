(() => {
  const rows = [...document.querySelectorAll('[role="option"]')];
  return {
    overlay: document.body.classList.contains("overlay-body"),
    visible: document.visibilityState,
    hasFocus: document.hasFocus(),
    rowCount: rows.length,
    firstRow: rows[0]?.innerText.replace(/\s+/g, " ").slice(0, 100) ?? null,
    selected: rows.find((row) => row.getAttribute("aria-selected") === "true")?.innerText
      .replace(/\s+/g, " ")
      .slice(0, 80) ?? null,
    search: document.querySelector('input[aria-label="Search clips"]')?.value ?? null,
    footer: document.body.innerText.replace(/\s+/g, " ").slice(-160),
  };
})()
