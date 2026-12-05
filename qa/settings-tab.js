(() => {
  const dialog = document.querySelector('[role="dialog"]');
  if (!dialog) return { found: false };
  const tab = [...dialog.querySelectorAll("nav button")].find(
    (entry) => entry.innerText.replace(/\s+/g, " ").trim() === process?.env?.TAB,
  );
  if (!tab) {
    return {
      found: false,
      tabs: [...dialog.querySelectorAll("nav button")].map((entry) =>
        entry.innerText.replace(/\s+/g, " ").trim(),
      ),
    };
  }
  tab.click();
  return { found: true };
})()
