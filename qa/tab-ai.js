(() => {
  const dialog = document.querySelector('[role="dialog"]');
  if (!dialog) return { found: false };
  const tab = [...dialog.querySelectorAll("nav button")].find(
    (entry) => entry.innerText.replace(/\s+/g, " ").trim() === "AI & Gemini",
  );
  if (!tab) return { found: false };
  tab.click();
  return { found: true };
})()
