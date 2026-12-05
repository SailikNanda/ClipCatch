(() => ({
  theme: document.documentElement.dataset.theme,
  background: getComputedStyle(document.body).backgroundColor,
  panel: (() => {
    const dialog = document.querySelector('[role="dialog"]');
    return dialog ? getComputedStyle(dialog).backgroundColor : null;
  })(),
  lightPressed: (() => {
    const dialog = document.querySelector('[role="dialog"]');
    const button = dialog
      ? [...dialog.querySelectorAll("button")].find((entry) => entry.innerText.trim() === "Light")
      : null;
    return button?.getAttribute("aria-pressed") ?? null;
  })(),
}))()
