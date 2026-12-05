(() => {
  const button = [...document.querySelectorAll("button")].find(
    (entry) => entry.getAttribute("title") === "Open Quick Access overlay",
  );
  if (!button) return { found: false };
  button.click();
  return { found: true };
})()
