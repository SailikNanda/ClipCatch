(() => {
  const input = document.querySelector('input[aria-label="Search clips"]');
  if (!input) return { found: false };
  input.dispatchEvent(
    new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }),
  );
  return { found: true, dispatched: true };
})()
