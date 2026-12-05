(() => {
  const input = document.querySelector('input[aria-label="Search clips"]');
  if (!input) return { found: false };
  input.focus();
  input.dispatchEvent(
    new KeyboardEvent("keydown", { key: "ArrowDown", bubbles: true, cancelable: true }),
  );
  const rows = [...document.querySelectorAll('[role="option"]')];
  return {
    found: true,
    selected: rows.find((row) => row.getAttribute("aria-selected") === "true")?.innerText
      .replace(/\s+/g, " ")
      .slice(0, 90) ?? null,
  };
})()
