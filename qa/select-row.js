(() => {
  const rows = [...document.querySelectorAll('[role="option"]')];
  const target = rows.find((row) => row.innerText.includes("ClipCatch resumed test"));
  if (!target) return { found: false, rows: rows.map((row) => row.innerText.slice(0, 60)) };
  target.click();
  return { found: true, count: rows.length };
})()
