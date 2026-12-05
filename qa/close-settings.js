(() => {
  const dialog = document.querySelector('[role="dialog"]');
  if (!dialog) return { found: false };
  const button = [...dialog.querySelectorAll("button")].find((entry) =>
    /close settings/i.test(entry.getAttribute("aria-label") ?? ""),
  );
  if (!button) return { found: false, reason: "no close button" };
  button.click();
  return { found: true };
})()
