(() => {
  const button = [...document.querySelectorAll("button")].find((entry) =>
    /resume clipboard capture/i.test(entry.getAttribute("title") ?? ""),
  );
  if (!button) return { found: false };
  button.click();
  return { found: true, previousTitle: button.getAttribute("title") };
})()
