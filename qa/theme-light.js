(() => {
  const dialog = document.querySelector('[role="dialog"]');
  if (!dialog) return { found: false, reason: "no dialog" };
  const button = [...dialog.querySelectorAll("button")].find(
    (entry) => entry.innerText.trim() === "Light",
  );
  if (!button) return { found: false, reason: "no light button" };
  button.click();
  return { found: true, pressed: button.getAttribute("aria-pressed") };
})()
