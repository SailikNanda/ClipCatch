(() => {
  const clear = [...document.querySelectorAll("main button")].find(
    (entry) => entry.innerText.trim() === "Clear",
  );
  if (!clear) return { found: false };
  clear.click();
  return { found: true };
})()
