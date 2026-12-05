(() => {
  const button = [...document.querySelectorAll("button")].find(
    (entry) => entry.innerText.trim() === "Copy",
  );
  if (!button) return { found: false };
  button.click();
  return { found: true };
})()
